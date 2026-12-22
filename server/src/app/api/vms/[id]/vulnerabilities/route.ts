import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { parseEnumList, parseLimit } from '@/lib/pagination'
import { loadVulnerabilityCounts, noVulnerabilities } from '@/lib/vulnerability-counts'

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'] as const
const FIX = ['available', 'none', 'all']
const DESCRIPTION_MAX = 300

/**
 * `fix=available` (default) lists what an update can fix, `fix=none` the rest.
 * `package` restricts the list to one installed package.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  const search = request.nextUrl.searchParams
  const limit = parseLimit(search.get('limit'), 100, 200)
  const severity = parseEnumList(search.get('severity'), SEVERITIES)
  const fix = search.get('fix') ?? 'available'
  const cursor = search.get('cursor') ?? '0'
  const packageId = search.get('package')
  if (limit === null) return NextResponse.json({ error: 'Invalid limit' }, { status: 400 })
  if (severity === null) return NextResponse.json({ error: 'Invalid severity' }, { status: 400 })
  if (!FIX.includes(fix)) return NextResponse.json({ error: 'Invalid fix' }, { status: 400 })
  if (!/^\d{1,7}$/.test(cursor)) return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 })

  const where: Prisma.VulnerabilityMatchWhereInput = {
    machineId: id,
    ...(packageId ? { packageId } : {}),
    ...(fix === 'all' ? {} : { fixedVersion: fix === 'none' ? null : { not: null } }),
    ...(severity.length ? { cve: { severity: { in: severity } } } : {}),
  }

  try {
    const [rows, counts] = await Promise.all([
      prisma.vulnerabilityMatch.findMany({
        where,
        orderBy: [{ cve: { score: { sort: 'desc', nulls: 'last' } } }, { cveId: 'desc' }, { id: 'asc' }],
        skip: Number(cursor),
        take: limit + 1,
        select: {
          id: true,
          cveId: true,
          fixedVersion: true,
          createdAt: true,
          cve: { select: { severity: true, score: true, description: true, publishedAt: true } },
          package: { select: { name: true, version: true, sourceName: true } },
        },
      }),
      loadVulnerabilityCounts(prisma, id),
    ])
    const { total, unfixed, ...bySeverity } = counts.get(id) ?? noVulnerabilities()

    return NextResponse.json({
      vulnerabilities: rows.slice(0, limit).map((row) => ({
        id: row.id,
        cveId: row.cveId,
        severity: row.cve.severity.toLowerCase(),
        score: row.cve.score,
        description: row.cve.description?.slice(0, DESCRIPTION_MAX) ?? null,
        publishedAt: row.cve.publishedAt,
        packageName: row.package.name,
        packageVersion: row.package.version,
        sourceName: row.package.sourceName,
        fixedVersion: row.fixedVersion,
        createdAt: row.createdAt,
      })),
      nextCursor: rows.length > limit ? String(Number(cursor) + limit) : null,
      total,
      unfixed,
      counts: bySeverity,
    })
  } catch (error) {
    console.error('Error fetching VM vulnerabilities:', error)
    return NextResponse.json({ error: 'Failed to fetch vulnerabilities' }, { status: 500 })
  }
}
