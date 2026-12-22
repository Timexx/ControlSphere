import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { getAccessibleMachineIds, type UserRole } from '@/lib/authorization'
import { createTtlCache } from '@/lib/ttl-cache'
import { loadVulnerabilityCounts } from '@/lib/vulnerability-counts'
import { compareDebianVersions } from '@/services/debian-version'
import { parseVulnCheck } from '@/services/vulnerability-check'
import type { Finding, Situation } from '@/types/overview'

export const dynamic = 'force-dynamic'

const situationCache = createTtlCache<Situation>(15_000)

async function loadSituation(ids: string[]): Promise<Situation> {
  const [machines, updates, counts, criticalBySource, critical, kernels, findings] = await Promise.all([
    prisma.machine.findMany({ where: { id: { in: ids } }, select: { id: true, vulnCheck: true } }),
    prisma.vMPackage.groupBy({ by: ['machineId'], where: { machineId: { in: ids }, status: 'security_update' }, _count: { _all: true } }),
    loadVulnerabilityCounts(prisma),
    prisma.$queryRaw<Array<{ name: string; critical: number }>>`
      SELECT coalesce(p."sourceName", p.name) AS name, count(DISTINCT m."cveId")::int AS critical
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      JOIN "VMPackage" p ON p.id = m."packageId"
      WHERE m."machineId" = ANY(${ids}) AND m."fixedVersion" IS NOT NULL AND c.severity = 'critical'
      GROUP BY 1
      ORDER BY 2 DESC, 1
      LIMIT 1`,
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(DISTINCT m."cveId")::int AS count
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      WHERE m."machineId" = ANY(${ids}) AND m."fixedVersion" IS NOT NULL AND c.severity = 'critical'`,
    // Vulnerabilities of the kernel are attached to the running one, not to the meta package that updates it
    prisma.$queryRaw<Array<{ machineId: string; version: string; fixes: string[] }>>`
      SELECT p."machineId", p.version, array_agg(DISTINCT m."fixedVersion") AS fixes
      FROM "VMPackage" p
      JOIN "VulnerabilityMatch" m ON m."packageId" = p.id AND m."fixedVersion" IS NOT NULL
      WHERE p."machineId" = ANY(${ids}) AND p.name LIKE 'linux-image-%'
      GROUP BY p.id`,
    prisma.$queryRaw<Finding[]>`
      SELECT type, severity, message, array_agg(DISTINCT "machineId") AS "machineIds"
      FROM "SecurityEvent"
      WHERE "machineId" = ANY(${ids}) AND status = 'open'
      GROUP BY 1, 2, 3
      ORDER BY count(DISTINCT "machineId") DESC, max("createdAt") DESC
      LIMIT 100`,
  ])

  const updateCount = new Map(updates.map((row) => [row.machineId, row._count._all]))
  const kernelOf = new Map(kernels.map((row) => [row.machineId, {
    from: row.version,
    to: row.fixes.sort(compareDebianVersions)[row.fixes.length - 1],
  }]))

  return {
    critical: critical[0]?.count ?? 0,
    topSource: criticalBySource[0] ?? null,
    machines: machines.map(({ id, vulnCheck }) => ({
      machineId: id,
      securityUpdates: updateCount.get(id) ?? 0,
      critical: counts.get(id)?.critical ?? 0,
      high: counts.get(id)?.high ?? 0,
      restartPending: parseVulnCheck(vulnCheck)?.restartPending === true,
      kernel: kernelOf.get(id) ?? null,
    })),
    findings,
  }
}

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const accessible = await getAccessibleMachineIds(session.user.id, session.user.role as UserRole)
    const ids = accessible === 'all'
      ? (await prisma.machine.findMany({ select: { id: true } })).map(({ id }) => id)
      : [...accessible]
    // The key is the exact set of visible machines, so users never share foreign results
    const key = ids.sort().join(',')
    return NextResponse.json(await situationCache.get(key, () => loadSituation(ids)))
  } catch (error) {
    console.error('Error fetching situation:', error)
    return NextResponse.json({ error: 'Failed to fetch situation' }, { status: 500 })
  }
}
