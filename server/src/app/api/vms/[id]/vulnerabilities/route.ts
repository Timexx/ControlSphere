import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { parseEnumList, parseLimit } from '@/lib/pagination'

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const
const DESCRIPTION_MAX = 300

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
  if (limit === null) return NextResponse.json({ error: 'Invalid limit' }, { status: 400 })
  if (severity === null) return NextResponse.json({ error: 'Invalid severity' }, { status: 400 })
  const cursor = search.get('cursor')

  const where: Prisma.VulnerabilityMatchWhereInput = { machineId: id }
  if (severity.length) {
    // "low" also covers every unrecognised severity, matching the counts below
    where.cve = severity.includes('low')
      ? { NOT: { severity: { in: SEVERITIES.filter((s) => !severity.includes(s)), mode: 'insensitive' } } }
      : { severity: { in: severity, mode: 'insensitive' } }
  }

  try {
    const [rows, countRows] = await Promise.all([
      prisma.vulnerabilityMatch.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          cveId: true,
          createdAt: true,
          cve: { select: { severity: true, score: true, description: true } },
          package: { select: { name: true, version: true } },
        },
      }),
      prisma.$queryRaw<Array<{ severity: string; count: number }>>`
        SELECT lower(c.severity) AS severity, count(*)::int AS count
        FROM "VulnerabilityMatch" m
        JOIN "Cve" c ON c.id = m."cveId"
        WHERE m."machineId" = ${id}
        GROUP BY 1
      `,
    ])

    const counts = { critical: 0, high: 0, medium: 0, low: 0 }
    let total = 0
    for (const row of countRows) {
      const bucket =
        row.severity === 'critical' || row.severity === 'high' || row.severity === 'medium'
          ? row.severity
          : 'low'
      counts[bucket] += row.count
      total += row.count
    }

    const page = rows.slice(0, limit)
    return NextResponse.json({
      vulnerabilities: page.map((row) => ({
        id: row.id,
        cveId: row.cveId,
        severity: row.cve.severity.toLowerCase(),
        score: row.cve.score,
        description: row.cve.description?.slice(0, DESCRIPTION_MAX) ?? null,
        packageName: row.package.name,
        packageVersion: row.package.version,
        createdAt: row.createdAt,
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
      total,
      counts,
    })
  } catch (error) {
    console.error('Error fetching VM vulnerabilities:', error)
    return NextResponse.json({ error: 'Failed to fetch vulnerabilities' }, { status: 500 })
  }
}
