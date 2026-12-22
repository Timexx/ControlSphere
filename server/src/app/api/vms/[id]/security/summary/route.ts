import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'

const SEVERITY_ORDER = ['info', 'low', 'medium', 'high', 'critical']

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
    const [eventGroups, vulnRows, lastScan] = await Promise.all([
      prisma.securityEvent.groupBy({
        by: ['severity'],
        where: { machineId: id, status: { in: ['open', 'ack'] } },
        _count: { _all: true },
      }),
      prisma.$queryRaw<Array<{ severity: string; count: number }>>`
        SELECT lower(c.severity) AS severity, count(DISTINCT m."cveId")::int AS count
        FROM "VulnerabilityMatch" m
        JOIN "Cve" c ON c.id = m."cveId"
        WHERE m."machineId" = ${id}
        GROUP BY 1
      `,
      prisma.packageScan.findFirst({
        where: { machineId: id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, summary: true },
      }),
    ])

    let openEvents = 0
    let highest = 0
    for (const group of eventGroups) {
      openEvents += group._count._all
      highest = Math.max(highest, SEVERITY_ORDER.indexOf(group.severity))
    }

    const vulnerabilities = { critical: 0, high: 0, medium: 0, low: 0, total: 0 }
    for (const row of vulnRows) {
      const bucket =
        row.severity === 'critical' || row.severity === 'high' || row.severity === 'medium'
          ? row.severity
          : 'low'
      vulnerabilities[bucket] += row.count
      vulnerabilities.total += row.count
    }

    return NextResponse.json({
      openEvents,
      highestSeverity: openEvents > 0 ? SEVERITY_ORDER[highest] : null,
      vulnerabilities,
      lastScan: lastScan ? { createdAt: lastScan.createdAt, ...parseSummary(lastScan.summary) } : null,
    })
  } catch (error) {
    console.error('Error fetching VM security summary:', error)
    return NextResponse.json({ error: 'Failed to fetch security summary' }, { status: 500 })
  }
}
