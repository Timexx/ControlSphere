import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { getAccessibleMachineIds, type UserRole } from '@/lib/authorization'
import { createTtlCache } from '@/lib/ttl-cache'
import type { Pulse, PulseSeries } from '@/types/overview'

export const dynamic = 'force-dynamic'

const BUCKET_MINUTES = 10
const BUCKETS = 144
const BUCKET_MS = BUCKET_MINUTES * 60_000

interface Row {
  machineId: string
  bucket: Date
  cpu: number
  ram: number
  disk: number
}

// Holds all machines; the access of the user is applied after reading it
const pulseCache = createTtlCache<Pulse>(60_000)

async function loadPulse(): Promise<Pulse> {
  const end = Math.floor(Date.now() / BUCKET_MS) * BUCKET_MS + BUCKET_MS
  const start = end - BUCKETS * BUCKET_MS
  // Without the Z: the column holds UTC without time zone
  const since = new Date(start).toISOString().slice(0, -1)
  // The 5 minute condensate is small and has the peaks; its last buckets may still be missing,
  // so the most recent half hour comes from the raw readings
  const rawSince = new Date(end - 4 * BUCKET_MS).toISOString().slice(0, -1)
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT "machineId", date_bin(make_interval(mins => ${BUCKET_MINUTES}::int), "bucketStart", TIMESTAMP '2000-01-01') AS bucket,
      round(max("cpuMax")::numeric, 1)::float8 AS cpu,
      round((sum("ramAvg" * samples) / sum(samples))::numeric, 1)::float8 AS ram,
      round((sum("diskAvg" * samples) / sum(samples))::numeric, 1)::float8 AS disk
    FROM "MetricRollup"
    WHERE resolution = 5 AND "bucketStart" >= ${since}::timestamp AND "bucketStart" < ${rawSince}::timestamp
    GROUP BY 1, 2
    UNION ALL
    SELECT "machineId", date_bin(make_interval(mins => ${BUCKET_MINUTES}::int), "timestamp", TIMESTAMP '2000-01-01') AS bucket,
      round(max("cpuUsage")::numeric, 1)::float8 AS cpu,
      round(avg("ramUsage")::numeric, 1)::float8 AS ram,
      round(avg("diskUsage")::numeric, 1)::float8 AS disk
    FROM "Metric"
    WHERE "timestamp" >= ${rawSince}::timestamp
    GROUP BY 1, 2
  `

  const series = new Map<string, PulseSeries>()
  const empty = () => Array<number | null>(BUCKETS).fill(null)
  for (const row of rows) {
    const index = Math.round((row.bucket.getTime() - start) / BUCKET_MS)
    if (index < 0 || index >= BUCKETS) continue
    let entry = series.get(row.machineId)
    if (!entry) {
      entry = { machineId: row.machineId, cpu: empty(), ram: empty(), disk: empty() }
      series.set(row.machineId, entry)
    }
    entry.cpu[index] = row.cpu
    entry.ram[index] = row.ram
    entry.disk[index] = row.disk
  }
  return { start: new Date(start).toISOString(), bucketMinutes: BUCKET_MINUTES, series: [...series.values()] }
}

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const [accessible, pulse] = await Promise.all([
      getAccessibleMachineIds(session.user.id, session.user.role as UserRole),
      pulseCache.get('all', loadPulse),
    ])
    const series = accessible === 'all' ? pulse.series : pulse.series.filter((s) => accessible.includes(s.machineId))
    return NextResponse.json({ ...pulse, series } satisfies Pulse)
  } catch (error) {
    console.error('Error fetching pulse:', error)
    return NextResponse.json({ error: 'Failed to fetch pulse' }, { status: 500 })
  }
}
