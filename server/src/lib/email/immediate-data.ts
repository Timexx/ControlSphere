/** What the immediate mails load on top of the data of the event. Never invents values. */

import { prisma } from '../prisma'
import { toBars, WARM_AT, type Bar } from './model'
import type { ImmediateDetail, VulnerabilityDetail } from './immediate'
import { optional } from './report-data'

const TIMEOUT_MS = 8_000
const HOUR_BARS = 30
const HOUR_MS = 3_600_000

type Of<K extends ImmediateDetail['kind']> = Extract<ImmediateDetail, { kind: K }>

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : typeof value === 'number' ? String(value) : undefined

const date = (value: unknown): Date | undefined => {
  const parsed = typeof value === 'string' ? new Date(value) : undefined
  return parsed && !isNaN(parsed.getTime()) ? parsed : undefined
}

export async function loadVulnerabilityDetails(
  machineId: string,
  items: VulnerabilityDetail[],
): Promise<VulnerabilityDetail[]> {
  const [cves, packages] = await Promise.all([
    optional('vulnerability descriptions', () => prisma.cve.findMany({
      where: { id: { in: items.map((i) => i.cveId) } },
      select: { id: true, description: true, score: true },
    }), TIMEOUT_MS),
    optional('package versions', () => prisma.vMPackage.findMany({
      where: { machineId, name: { in: items.map((i) => i.packageName) } },
      select: { name: true, version: true, sourceName: true },
    }), TIMEOUT_MS),
  ])
  const cveById = new Map((cves ?? []).map((c) => [c.id, c]))
  const packageByName = new Map((packages ?? []).map((p) => [p.name, p]))
  return items.map((item) => ({
    ...item,
    description: cveById.get(item.cveId)?.description,
    score: cveById.get(item.cveId)?.score,
    installedVersion: packageByName.get(item.packageName)?.version,
    sourceName: packageByName.get(item.packageName)?.sourceName ?? undefined,
  }))
}

export async function loadOffline(machineId: string, now = Date.now()): Promise<Of<'offline'>> {
  const [machine, others, last, readings] = await Promise.all([
    optional('machine', () => prisma.machine.findUnique({ where: { id: machineId }, select: { lastSeen: true } }), TIMEOUT_MS),
    optional('machine states', () => prisma.machine.count({ where: { id: { not: machineId }, status: { not: 'online' } } }), TIMEOUT_MS),
    optional('last reading', () => prisma.metric.findFirst({
      where: { machineId },
      orderBy: { timestamp: 'desc' },
      select: { cpuUsage: true, ramUsage: true, uptime: true },
    }), TIMEOUT_MS),
    optional('readings', () => prisma.metric.findMany({
      where: { machineId, timestamp: { gte: new Date(now - HOUR_MS) } },
      select: { cpuUsage: true, timestamp: true },
    }), TIMEOUT_MS),
  ])

  let bars: Bar[] | undefined
  if (readings?.length) {
    const peaks = Array<number | null>(HOUR_BARS).fill(null)
    for (const reading of readings) {
      const index = Math.min(HOUR_BARS - 1, Math.floor((reading.timestamp.getTime() - (now - HOUR_MS)) / (HOUR_MS / HOUR_BARS)))
      if (index >= 0) peaks[index] = Math.max(peaks[index] ?? 0, reading.cpuUsage)
    }
    bars = toBars(peaks.map((value) => ({ value, hot: (value ?? 0) >= WARM_AT })))
  }

  return {
    kind: 'offline',
    others: others ?? undefined,
    lastSeen: machine?.lastSeen ?? undefined,
    cpu: last?.cpuUsage,
    ram: last?.ramUsage,
    uptimeSeconds: last?.uptime,
    bars,
  }
}

export async function loadEvent(
  eventId: string | undefined,
  type: string,
  message: string,
): Promise<Of<'event'>> {
  const row = eventId
    ? await optional('security event', () => prisma.securityEvent.findUnique({ where: { id: eventId }, select: { data: true } }), TIMEOUT_MS)
    : null
  let data: Record<string, unknown> = {}
  try { data = JSON.parse(row?.data ?? '{}') ?? {} } catch {}

  const sourceIp = text(data.source_ip)
  const source = sourceIp
    ? await optional('source machine', () => prisma.machine.findFirst({ where: { ip: sourceIp }, select: { hostname: true } }), TIMEOUT_MS)
    : null
  const attempts = Number(data.attempt_count)

  return {
    kind: 'event',
    type,
    message,
    path: text(data.path) ?? text(data.targetPath),
    sourceIp,
    sourceHost: source?.hostname,
    attempts: Number.isInteger(attempts) && attempts > 0 ? attempts : undefined,
    lastAttempt: date(data.last_attempt),
  }
}

export async function loadJob(job: Omit<Of<'job'>, 'kind' | 'rows'> & { jobId: string }): Promise<Of<'job'>> {
  const { jobId, name, status, total, succeeded, failed } = job
  const executions = await optional('job executions', () => prisma.jobExecution.findMany({
    where: { jobId },
    select: { status: true, error: true, machine: { select: { id: true, hostname: true } } },
    orderBy: { createdAt: 'asc' },
    take: 200,
  }), TIMEOUT_MS)
  return {
    kind: 'job',
    name, status, total, succeeded, failed,
    rows: (executions ?? []).map((e) => ({
      hostname: e.machine.hostname,
      machineId: e.machine.id,
      status: e.status,
      error: e.error,
    })),
  }
}

export async function loadMachineIp(machineId: string): Promise<string | undefined> {
  const machine = await optional('machine address', () => prisma.machine.findUnique({ where: { id: machineId }, select: { ip: true } }), TIMEOUT_MS)
  return machine?.ip ?? undefined
}
