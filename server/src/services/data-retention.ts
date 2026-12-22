import type { PrismaClient } from '@prisma/client'
import { CLOSED_BY_SYSTEM } from '../lib/security-findings'

export const RESOLVED_EVENT_DAYS = 90
export const PACKAGE_SCAN_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000
/** Not while everything reconnects after a start */
const FIRST_RUN_MS = 10 * 60 * 1000
const BATCH = 5000
const PAUSE_MS = 200

/** Deletes what nobody looks at any more, once a day and in small steps. */
export class DataRetention {
  private timers: NodeJS.Timeout[] = []
  private stopped = false

  constructor(
    private readonly prisma: PrismaClient,
    private readonly pauseMs = PAUSE_MS,
  ) {}

  start(): void {
    const run = () => this.run().catch((error) => console.error('[retention] failed:', (error as Error).message))
    this.timers = [setTimeout(run, FIRST_RUN_MS), setInterval(run, DAY_MS)]
  }

  stop(): void {
    this.stopped = true
    this.timers.forEach(clearTimeout)
  }

  async run(now = Date.now()): Promise<{ events: number; scans: number }> {
    const before = (days: number) => new Date(now - days * DAY_MS)

    // A setting that a user has accepted stays known, or it would be news again
    const eventsBefore = before(RESOLVED_EVENT_DAYS)
    const events = await this.inBatches(() => this.prisma.$executeRaw`
      DELETE FROM "SecurityEvent" WHERE id IN (
        SELECT id FROM "SecurityEvent"
        WHERE status = 'resolved' AND COALESCE("resolvedAt", "updatedAt") < ${eventsBefore}
          AND NOT (type = 'drift' AND "resolvedBy" IS DISTINCT FROM ${CLOSED_BY_SYSTEM})
        LIMIT ${BATCH})`)

    // The last scan of a machine stays, even if it has been offline for months
    const scansBefore = before(PACKAGE_SCAN_DAYS)
    const scans = await this.inBatches(() => this.prisma.$executeRaw`
      DELETE FROM "PackageScan" WHERE id IN (
        SELECT s.id FROM "PackageScan" s
        WHERE s."createdAt" < ${scansBefore}
          AND EXISTS (SELECT 1 FROM "PackageScan" n WHERE n."machineId" = s."machineId" AND n."createdAt" > s."createdAt")
        LIMIT ${BATCH})`)

    if (events || scans) console.log(`[retention] deleted ${events} resolved events and ${scans} scans`)
    return { events, scans }
  }

  private async inBatches(deleteBatch: () => Promise<number>): Promise<number> {
    let total = 0
    while (!this.stopped) {
      const count = await deleteBatch()
      total += count
      if (count < BATCH) break
      await new Promise((resolve) => setTimeout(resolve, this.pauseMs))
    }
    return total
  }
}
