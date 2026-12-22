import { NextResponse } from 'next/server'
import { getAccessibleMachineIds } from '@/lib/authorization'
import { prisma } from '@/lib/prisma'
import { guardRole } from '@/lib/route-guards'
import { createTtlCache } from '@/lib/ttl-cache'
import type { SecuritySource, SecuritySources } from '@/types/overview'

export const dynamic = 'force-dynamic'

const sourcesCache = createTtlCache<SecuritySources>(30_000)

async function loadSources(ids: string[]): Promise<SecuritySources> {
  const [sources, totals] = await Promise.all([
    prisma.$queryRaw<SecuritySource[]>`
      SELECT coalesce(p."sourceName", p.name) AS name,
        array_agg(DISTINCT m."machineId") AS "machineIds",
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'critical')::int AS critical,
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'high')::int AS high,
        count(DISTINCT c.id)::int AS total
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      JOIN "VMPackage" p ON p.id = m."packageId"
      WHERE m."machineId" = ANY(${ids}) AND m."fixedVersion" IS NOT NULL
      GROUP BY 1
      ORDER BY critical DESC, high DESC, total DESC, name`,
    prisma.$queryRaw<Array<Omit<SecuritySources, 'sources'>>>`
      SELECT count(*) FILTER (WHERE fixable AND severity = 'critical')::int AS critical,
        count(*) FILTER (WHERE fixable AND severity = 'high')::int AS high,
        count(*) FILTER (WHERE fixable)::int AS total,
        count(*) FILTER (WHERE NOT fixable)::int AS unfixed
      FROM (
        SELECT c.severity, bool_or(m."fixedVersion" IS NOT NULL) AS fixable
        FROM "VulnerabilityMatch" m
        JOIN "Cve" c ON c.id = m."cveId"
        WHERE m."machineId" = ANY(${ids})
        GROUP BY c.id
      ) found`,
  ])
  return { ...(totals[0] ?? { critical: 0, high: 0, total: 0, unfixed: 0 }), sources }
}

export async function GET() {
  const guard = await guardRole('read')
  if (!guard.ok) return guard.response
  try {
    const accessible = await getAccessibleMachineIds(guard.user.id, guard.user.role)
    const ids = accessible === 'all'
      ? (await prisma.machine.findMany({ select: { id: true } })).map(({ id }) => id)
      : [...accessible]
    // The key is the exact set of visible machines, so users never share foreign results
    return NextResponse.json(await sourcesCache.get(ids.sort().join(','), () => loadSources(ids)))
  } catch (error) {
    console.error('Error fetching vulnerability sources:', error)
    return NextResponse.json({ error: 'Failed to fetch vulnerability sources' }, { status: 500 })
  }
}
