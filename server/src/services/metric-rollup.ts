import type { PrismaClient } from '@prisma/client'

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

/** How finely readings are condensed, and how long each kind is kept. */
export const RESOLUTIONS = [
  { minutes: 5, keepDays: 30 },
  { minutes: 60, keepDays: 92 },
  { minutes: 1440, keepDays: null },
] as const

/** Readings older than this are only kept condensed. */
export const READING_DAYS = 7
const BATCH = 5000

/** Not while everything reconnects after a start */
const FIRST_RUN_MS = MINUTE_MS
const INTERVAL_MS = 5 * MINUTE_MS
/** A reading gets its time before it is written */
const SETTLE_MS = MINUTE_MS
const PAUSE_MS = 200

/** All buckets start at multiples of their length since 1970, in UTC. */
const floorTo = (time: number, length: number) => Math.floor(time / length) * length

/**
 * Condenses readings into 5-minute, hourly and daily values. Only finished
 * buckets are written, so none of them ever changes. The first run works
 * through everything that has been collected so far, one day at a time.
 */
export class MetricRollup {
  private timers: NodeJS.Timeout[] = []
  private stopped = false
  private running = false

  constructor(
    private readonly prisma: PrismaClient,
    private readonly pauseMs = PAUSE_MS,
  ) {}

  start(): void {
    const run = () => this.run().catch((error) => console.error('[metrics] rollup failed:', (error as Error).message))
    this.timers = [setTimeout(run, FIRST_RUN_MS), setInterval(run, INTERVAL_MS)]
  }

  stop(): void {
    this.stopped = true
    this.timers.forEach(clearTimeout)
  }

  async run(now = Date.now()): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      for (const { minutes, keepDays } of RESOLUTIONS) {
        const oldest = keepDays === null ? 0 : now - keepDays * DAY_MS
        await this.condense(minutes, oldest, now)
        if (this.stopped) return // nothing may be dropped before it is condensed
        if (keepDays !== null) await this.dropRollups(minutes, new Date(oldest))
      }
      await this.dropReadings(new Date(now - READING_DAYS * DAY_MS))
    } finally {
      this.running = false
    }
  }

  private async condense(minutes: number, oldest: number, now: number): Promise<void> {
    const length = minutes * MINUTE_MS
    const end = floorTo(now - SETTLE_MS, length)
    const last = await this.lastBucket(minutes)
    const first = last === null ? await this.firstReading() : last + length
    if (first === null) return

    let from = floorTo(Math.max(first, oldest), length)
    const startedAt = Date.now()
    let days = 0
    while (from < end && !this.stopped) {
      const to = Math.min(end, floorTo(from, DAY_MS) + DAY_MS)
      await this.condenseWindow(minutes, new Date(from), new Date(to))
      from = to
      if (++days > 1) await new Promise((resolve) => setTimeout(resolve, this.pauseMs))
    }
    if (days > 2) {
      console.log(`[metrics] condensed ${days} days to ${minutes} min in ${Math.round((Date.now() - startedAt) / 1000)} s`)
    }
  }

  // Dates are bound as timestamptz, while the columns hold UTC without a zone.
  // Without the conversion the session time zone would shift every window.

  private async lastBucket(minutes: number): Promise<number | null> {
    const [row] = await this.prisma.$queryRaw<Array<{ ms: number | null }>>`
      SELECT (extract(epoch FROM max("bucketStart")) * 1000)::float8 AS ms
      FROM "MetricRollup" WHERE resolution = ${minutes}::int`
    return row?.ms ?? null
  }

  private async firstReading(): Promise<number | null> {
    const [row] = await this.prisma.$queryRaw<Array<{ ms: number | null }>>`
      SELECT (extract(epoch FROM min(f."timestamp")) * 1000)::float8 AS ms
      FROM "Machine" m
      CROSS JOIN LATERAL (
        SELECT "timestamp" FROM "Metric" WHERE "machineId" = m.id ORDER BY "timestamp" LIMIT 1
      ) f`
    return row?.ms ?? null
  }

  // One index range per machine: with a list of machines in one condition,
  // PostgreSQL 17 read the whole index (12 s instead of 0.04 s).
  private condenseWindow(minutes: number, from: Date, to: Date): Promise<number> {
    return this.prisma.$executeRaw`
      INSERT INTO "MetricRollup" (
        "machineId", resolution, "bucketStart", samples,
        "cpuAvg", "cpuMin", "cpuMax", "ramAvg", "ramMin", "ramMax", "ramTotal",
        "diskAvg", "diskMin", "diskMax", "diskTotal", uptime
      )
      SELECT m.id, ${minutes}::int, x.*
      FROM "Machine" m
      CROSS JOIN LATERAL (
        SELECT date_bin(make_interval(mins => ${minutes}::int), "timestamp", TIMESTAMP '2000-01-01') AS bucket,
          count(*),
          avg("cpuUsage"), min("cpuUsage"), max("cpuUsage"),
          avg("ramUsage"), min("ramUsage"), max("ramUsage"), max("ramTotal"),
          avg("diskUsage"), min("diskUsage"), max("diskUsage"), max("diskTotal"),
          max(uptime)
        FROM "Metric"
        WHERE "machineId" = m.id
          AND "timestamp" >= ${from}::timestamptz AT TIME ZONE 'UTC'
          AND "timestamp" < ${to}::timestamptz AT TIME ZONE 'UTC'
        GROUP BY bucket
      ) x
      ON CONFLICT DO NOTHING`
  }

  private dropRollups(minutes: number, before: Date): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM "MetricRollup"
      WHERE resolution = ${minutes}::int AND "bucketStart" < ${before}::timestamptz AT TIME ZONE 'UTC'`
  }

  /** The newest reading of a machine stays, or an offline machine would lose its last values. */
  private async dropReadings(before: Date): Promise<void> {
    const machines = await this.prisma.machine.findMany({ select: { id: true } })
    for (const { id } of machines) {
      let count = BATCH
      while (count === BATCH && !this.stopped) {
        count = await this.prisma.$executeRaw`
          DELETE FROM "Metric" WHERE id IN (
            SELECT id FROM "Metric"
            WHERE "machineId" = ${id}
              AND "timestamp" < ${before}::timestamptz AT TIME ZONE 'UTC'
              AND "timestamp" < (SELECT max("timestamp") FROM "Metric" WHERE "machineId" = ${id})
            ORDER BY "timestamp" LIMIT ${BATCH})`
        if (count === BATCH) await new Promise((resolve) => setTimeout(resolve, this.pauseMs))
      }
    }
  }
}
