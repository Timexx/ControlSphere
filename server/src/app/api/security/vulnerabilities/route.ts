import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { getAccessibleMachineIds } from '@/lib/authorization'
import { createTtlCache } from '@/lib/ttl-cache'
import { loadEventStats } from '@/lib/event-stats'
import { loadVulnerabilityCounts } from '@/lib/vulnerability-counts'

export const dynamic = 'force-dynamic'

type VulnerabilitySummary = { critical: number; high: number; affectedMachines: number; criticalEvents: number }

const summaryCache = createTtlCache<VulnerabilitySummary>(15_000)

export async function GET() {
  try {
    const session = await getSession()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const accessibleIds = await getAccessibleMachineIds(session.user.id, (session.user as any).role || 'user')
    // The key is the exact set of visible machines, so users never share foreign results
    const cacheKey = accessibleIds === 'all' ? 'all' : `ids:${[...accessibleIds].sort().join(',')}`
    const summary = await summaryCache.get(cacheKey, async () => {
      const machineIds = accessibleIds === 'all' ? undefined : accessibleIds
      const [cves, events] = await Promise.all([
        // Each CVE once, no matter how many machines and packages have it
        prisma.$queryRaw<Array<{ severity: string; count: number }>>`
          SELECT c.severity, count(DISTINCT c.id)::int AS count
          FROM "VulnerabilityMatch" m
          JOIN "Cve" c ON c.id = m."cveId"
          WHERE m."fixedVersion" IS NOT NULL AND c.severity IN ('critical', 'high')
            AND (${machineIds === undefined} OR m."machineId" = ANY(${machineIds ?? []}))
          GROUP BY 1
        `,
        // Open security events (drift, integrity, etc.) – shown separately from CVEs
        loadEventStats(prisma, machineIds)
      ])
      const countOf = (severity: string) => cves.find((row) => row.severity === severity)?.count ?? 0
      const counts = await loadVulnerabilityCounts(prisma)
      const visible = [...counts].filter(([id]) => machineIds === undefined || machineIds.includes(id))

      return {
        critical: countOf('critical'),
        high: countOf('high'),
        affectedMachines: visible.filter(([, c]) => c.critical > 0).length,
        criticalEvents: [...events.values()].reduce((sum, stats) => sum + stats.serious, 0)
      }
    })

    return NextResponse.json(summary)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json(
        { critical: 0, high: 0, affectedMachines: 0, criticalEvents: 0, warning: `Database error (${error.code})` },
        { status: 500 }
      )
    }
    console.error('Failed to load vulnerability summary:', error)
    return NextResponse.json(
      { error: 'Failed to load vulnerability summary' },
      { status: 500 }
    )
  }
}
