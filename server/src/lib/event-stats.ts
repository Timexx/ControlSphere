import type { PrismaClient } from '@prisma/client'

/**
 * The one definition of "open events" for all pages: not closed, and at least
 * medium. Low ones (e.g. files changed by a package update) are for the record
 * and never make a machine look bad.
 */

const ORDER = ['info', 'low', 'medium', 'high', 'critical']

export const severityRank = (severity: string): number => ORDER.indexOf(severity)

export interface EventStats {
  open: number
  /** critical and high */
  serious: number
  highest: string | null
}

export const NO_EVENTS: EventStats = { open: 0, serious: 0, highest: null }

export async function loadEventStats(
  prisma: Pick<PrismaClient, 'securityEvent'>,
  machineIds?: string[],
): Promise<Map<string, EventStats>> {
  const groups = await prisma.securityEvent.groupBy({
    by: ['machineId', 'severity'],
    where: {
      ...(machineIds ? { machineId: { in: machineIds } } : {}),
      status: { in: ['open', 'ack'] },
      severity: { in: ['medium', 'high', 'critical'] },
    },
    _count: { _all: true },
  })
  const stats = new Map<string, EventStats>()
  for (const { machineId, severity, _count } of groups) {
    const entry = stats.get(machineId) ?? { ...NO_EVENTS }
    entry.open += _count._all
    if (severity !== 'medium') entry.serious += _count._all
    if (severityRank(severity) > severityRank(entry.highest ?? '')) entry.highest = severity
    stats.set(machineId, entry)
  }
  return stats
}
