import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { loadEventStats, NO_EVENTS } from '@/lib/event-stats'
import { listChecks, securityStatus } from '@/lib/security-checks'
import { parseVulnCheck } from '@/services/vulnerability-check'
import { loadVulnerabilityCounts, noVulnerabilities } from '@/lib/vulnerability-counts'

function parseSummary(raw: string | null): { updates: number; securityUpdates: number } {
  let parsed: { updates?: unknown; securityUpdates?: unknown } | null = null
  try {
    parsed = raw ? JSON.parse(raw) : null
  } catch {
    parsed = null
  }
  const num = (value: unknown) => (typeof value === 'number' ? value : 0)
  return { updates: num(parsed?.updates), securityUpdates: num(parsed?.securityUpdates) }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  try {
    const [eventStats, vulnerabilityCounts, lastScan, machine] = await Promise.all([
      loadEventStats(prisma, [id]),
      loadVulnerabilityCounts(prisma, id),
      prisma.packageScan.findFirst({
        where: { machineId: id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, summary: true },
      }),
      prisma.machine.findUnique({ where: { id }, select: { securityChecks: true, vulnCheck: true } }),
    ])

    const events = eventStats.get(id) ?? NO_EVENTS
    const vulnerabilities = vulnerabilityCounts.get(id) ?? noVulnerabilities()
    const checks = listChecks(machine ?? {})
    return NextResponse.json({
      openEvents: events.open,
      highestSeverity: events.highest,
      vulnerabilities,
      checks,
      restartPending: parseVulnCheck(machine?.vulnCheck)?.restartPending === true,
      securityStatus: securityStatus(events, vulnerabilities, checks),
      lastScan: lastScan ? { createdAt: lastScan.createdAt, ...parseSummary(lastScan.summary) } : null,
    })
  } catch (error) {
    console.error('Error fetching VM security summary:', error)
    return NextResponse.json({ error: 'Failed to fetch security summary' }, { status: 500 })
  }
}
