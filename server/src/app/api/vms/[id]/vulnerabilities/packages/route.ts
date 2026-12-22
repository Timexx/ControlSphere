import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { compareDebianVersions } from '@/services/debian-version'

interface Row {
  packageId: string
  name: string
  version: string
  status: string
  critical: number
  high: number
  medium: number
  low: number
  unknown: number
  total: number
  fixes: string[]
}

/** Packages an update would make safer, the worst first. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  try {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT p.id AS "packageId", p.name, p.version, p.status,
        count(*) FILTER (WHERE c.severity = 'critical')::int AS critical,
        count(*) FILTER (WHERE c.severity = 'high')::int AS high,
        count(*) FILTER (WHERE c.severity = 'medium')::int AS medium,
        count(*) FILTER (WHERE c.severity = 'low')::int AS low,
        count(*) FILTER (WHERE c.severity = 'unknown')::int AS unknown,
        count(*)::int AS total,
        array_agg(DISTINCT m."fixedVersion") AS fixes
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      JOIN "VMPackage" p ON p.id = m."packageId"
      WHERE m."machineId" = ${id} AND m."fixedVersion" IS NOT NULL
      GROUP BY p.id
      ORDER BY critical DESC, high DESC, total DESC, p.name
    `
    return NextResponse.json({
      packages: rows.map(({ fixes, ...row }) => ({
        ...row,
        // The version that fixes everything
        fixedVersion: fixes.sort(compareDebianVersions)[fixes.length - 1],
      })),
    })
  } catch (error) {
    console.error('Error fetching vulnerable packages:', error)
    return NextResponse.json({ error: 'Failed to fetch vulnerable packages' }, { status: 500 })
  }
}
