/**
 * Situation and pulse for the report. Each part fails on its own: the report is
 * then sent without it.
 */

import { readAgentManifest } from '../agent-manifest'
import { prisma } from '../prisma'
import type { ReportFinding, ReportPulse, ReportSituation } from './report'

const TIMEOUT_MS = 15_000
const BUCKET_MINUTES = 30
const BUCKETS = 48
const BUCKET_MS = BUCKET_MINUTES * 60_000

/** null instead of an error or an endless wait */
export async function optional<T>(what: string, load: () => Promise<T>, timeoutMs = TIMEOUT_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      load(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs) }),
    ])
  } catch (error) {
    console.error(`[notifications] ${what} could not be loaded:`, (error as Error).message)
    return null
  } finally {
    clearTimeout(timer)
  }
}

function restartPending(vulnCheck: string | null): boolean {
  try {
    return JSON.parse(vulnCheck ?? 'null')?.restartPending === true
  } catch {
    return false
  }
}

async function loadSituation(): Promise<ReportSituation> {
  const machines = await prisma.machine.findMany({
    select: { id: true, hostname: true, status: true, agentVersion: true, vulnCheck: true },
  })
  const [updates, critical, findings, manifest] = await Promise.all([
    prisma.vMPackage.groupBy({ by: ['machineId'], where: { status: 'security_update' }, _count: { _all: true } }),
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(DISTINCT m."cveId")::int AS count
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      WHERE m."fixedVersion" IS NOT NULL AND c.severity = 'critical'`,
    prisma.$queryRaw<ReportFinding[]>`
      SELECT type, severity, message, array_agg(DISTINCT "machineId") AS "machineIds"
      FROM "SecurityEvent"
      WHERE status = 'open' AND severity IN ('medium', 'high', 'critical')
      GROUP BY 1, 2, 3
      ORDER BY count(DISTINCT "machineId") DESC, max("createdAt") DESC
      LIMIT 100`,
    readAgentManifest(),
  ])

  const updateCount = new Map(updates.map((row) => [row.machineId, row._count._all]))
  return {
    machines: machines.map((m) => ({
      id: m.id,
      hostname: m.hostname,
      online: m.status === 'online',
      agentVersion: m.agentVersion,
      securityUpdates: updateCount.get(m.id) ?? 0,
      restartPending: restartPending(m.vulnCheck),
    })),
    critical: critical[0]?.count ?? 0,
    findings,
    latestAgent: manifest?.version ?? null,
  }
}

interface PulseRow {
  machineId: string
  bucket: Date
  cpu: number
}

async function loadPulse(now: number): Promise<ReportPulse> {
  const end = Math.floor(now / BUCKET_MS) * BUCKET_MS + BUCKET_MS
  const start = end - BUCKETS * BUCKET_MS
  // Without the Z: the column holds UTC without time zone
  const since = new Date(start).toISOString().slice(0, -1)
  // The last condensed readings may still be missing, so the end comes from the raw ones
  const rawSince = new Date(end - 2 * BUCKET_MS).toISOString().slice(0, -1)
  const rows = await prisma.$queryRaw<PulseRow[]>`
    SELECT "machineId", date_bin(make_interval(mins => ${BUCKET_MINUTES}::int), "bucketStart", TIMESTAMP '2000-01-01') AS bucket,
      max("cpuMax")::float8 AS cpu
    FROM "MetricRollup"
    WHERE resolution = 5 AND "bucketStart" >= ${since}::timestamp AND "bucketStart" < ${rawSince}::timestamp
    GROUP BY 1, 2
    UNION ALL
    SELECT "machineId", date_bin(make_interval(mins => ${BUCKET_MINUTES}::int), "timestamp", TIMESTAMP '2000-01-01') AS bucket,
      max("cpuUsage")::float8 AS cpu
    FROM "Metric"
    WHERE "timestamp" >= ${rawSince}::timestamp
    GROUP BY 1, 2`

  const values = Array.from({ length: BUCKETS }, () => [] as number[])
  let top: PulseRow | null = null
  for (const row of rows) {
    const index = Math.round((row.bucket.getTime() - start) / BUCKET_MS)
    if (index < 0 || index >= BUCKETS) continue
    values[index].push(row.cpu)
    if (!top || row.cpu > top.cpu) top = row
  }

  const host = top
    ? await prisma.machine.findUnique({ where: { id: top.machineId }, select: { hostname: true } })
    : null
  return {
    buckets: values.map((list) => ({
      average: list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null,
      peak: list.length ? Math.max(...list) : null,
    })),
    busiest: top && host ? { hostname: host.hostname, percent: top.cpu, time: top.bucket } : null,
  }
}

export async function loadReportData(now = new Date()): Promise<{
  situation: ReportSituation | null
  pulse: ReportPulse | null
}> {
  const [situation, pulse] = await Promise.all([
    optional('situation', loadSituation),
    optional('pulse', () => loadPulse(now.getTime())),
  ])
  return { situation, pulse }
}
