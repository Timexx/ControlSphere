import type { Prisma, PrismaClient } from '@prisma/client'
import { findEventsByFingerprint } from './event-fingerprint'
import { severityRank } from './event-stats'

/**
 * Turns what agents report into security events.
 *
 * Something that happened (a changed file, failed logins) is a new event if it
 * happens again after the last one was closed. A setting is a state: it is
 * reported with every scan, so closing its event accepts it, and the event is
 * closed by itself once the setting is gone.
 */

const WRITE_CHUNK = 500
const REFRESH_MS = 60 * 60 * 1000
/** Stored in SecurityEvent.resolvedBy when no person closed the event */
export const CLOSED_BY_SYSTEM = 'system'

export interface Finding {
  fingerprint: string
  type: string
  severity: string
  message: string
  data: string
  policyId?: string | null
}

export interface CreatedEvent {
  id: string
  type: string
  severity: string
  message: string
  createdAt: Date
}

export async function recordFindings(
  prisma: PrismaClient,
  machineId: string,
  findings: Finding[],
  isState: (finding: Finding) => boolean = (finding) => finding.type === 'drift',
): Promise<{ created: CreatedEvent[]; updated: number }> {
  const unique = new Map(findings.map((f) => [f.fingerprint, f]))
  const known = await findEventsByFingerprint(prisma, machineId, unique.keys())
  const create: Prisma.SecurityEventCreateManyInput[] = []
  let updated = 0

  for (const [fingerprint, finding] of unique) {
    const { type, severity, message, data, policyId = null } = finding
    const event = known.get(fingerprint)
    if (!event || (event.status === 'resolved' && !(isState(finding) && event.resolvedBy !== CLOSED_BY_SYSTEM))) {
      create.push({ machineId, policyId, type, severity, message, data, fingerprint })
      continue
    }
    if (event.status === 'resolved') continue // accepted by a user
    const escalated = severityRank(severity) > severityRank(event.severity)
    const worst = escalated || isState(finding) ? severity : event.severity
    const changed = event.message !== message || event.severity !== worst
    if (!changed && Date.now() - event.updatedAt.getTime() < REFRESH_MS) continue
    await prisma.securityEvent.update({
      where: { id: event.id },
      data: {
        message, data, severity: worst, updatedAt: new Date(),
        ...(escalated && event.status === 'ack' ? { status: 'open' } : {}),
      },
    })
    updated++
  }

  const created: CreatedEvent[] = []
  for (let i = 0; i < create.length; i += WRITE_CHUNK) {
    created.push(...(await prisma.securityEvent.createManyAndReturn({
      data: create.slice(i, i + WRITE_CHUNK),
      select: { id: true, type: true, severity: true, message: true, createdAt: true },
    })))
  }
  return { created, updated }
}

/** Closes the events of settings that a complete check no longer found. */
export async function closeGoneStates(
  prisma: PrismaClient,
  machineId: string,
  type: string,
  present: string[],
): Promise<number> {
  const gone = { machineId, type, OR: [{ fingerprint: null }, { fingerprint: { notIn: present } }] }
  const closed = await prisma.securityEvent.updateMany({
    where: { ...gone, status: { in: ['open', 'ack'] } },
    data: { status: 'resolved', resolvedAt: new Date(), resolvedBy: CLOSED_BY_SYSTEM },
  })
  // An accepted setting that comes back later is news again
  await prisma.securityEvent.updateMany({
    where: { AND: [gone, { status: 'resolved', OR: [{ resolvedBy: null }, { resolvedBy: { not: CLOSED_BY_SYSTEM } }] }] },
    data: { resolvedBy: CLOSED_BY_SYSTEM },
  })
  return closed.count
}
