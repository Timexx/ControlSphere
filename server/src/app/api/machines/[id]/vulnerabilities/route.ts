import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { parseEnumList } from '@/lib/pagination'
import { guardMachineAccess } from '@/lib/route-guards'
import { compareDebianVersions } from '@/services/debian-version'
import { parseVulnCheck } from '@/services/vulnerability-check'
import type { MachineVulnerabilities, SourceVulnerabilities, VulnerabilityPage } from '@/types/overview'

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'] as const
const PAGE_SIZE = 25
const TOP_UNFIXED = 5
const DESCRIPTION_MAX = 300

const newest = (versions: string[]) => versions.sort(compareDebianVersions)[versions.length - 1]

/**
 * Vulnerabilities of a machine by source package, each CVE counted once per source.
 * With `source` the vulnerabilities of that one an update closes, the worst first.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  const search = request.nextUrl.searchParams
  const source = search.get('source')
  const cursor = search.get('cursor') ?? '0'
  const severity = parseEnumList(search.get('severity'), SEVERITIES)
  if (severity === null) return NextResponse.json({ error: 'Invalid severity' }, { status: 400 })
  if (!/^\d{1,7}$/.test(cursor)) return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 })

  try {
    return NextResponse.json(source === null
      ? await loadSources(id)
      : await loadPage(id, source, severity, Number(cursor)))
  } catch (error) {
    console.error('Error fetching machine vulnerabilities:', error)
    return NextResponse.json({ error: 'Failed to fetch vulnerabilities' }, { status: 500 })
  }
}

async function loadSources(machineId: string): Promise<MachineVulnerabilities> {
  type Row = Omit<SourceVulnerabilities, 'version' | 'fixedVersion'> & { versions: string[]; fixes: string[] }
  const [rows, unfixed, total, machine] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT coalesce(p."sourceName", p.name) AS name,
        array_agg(DISTINCT p.name) AS packages,
        array_agg(DISTINCT p.version) AS versions,
        array_agg(DISTINCT m."fixedVersion") AS fixes,
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'critical')::int AS critical,
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'high')::int AS high,
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'medium')::int AS medium,
        count(DISTINCT c.id) FILTER (WHERE c.severity = 'low')::int AS low,
        count(DISTINCT c.id) FILTER (WHERE c.severity NOT IN ('critical', 'high', 'medium', 'low'))::int AS unknown,
        count(DISTINCT c.id)::int AS total
      FROM "VulnerabilityMatch" m
      JOIN "Cve" c ON c.id = m."cveId"
      JOIN "VMPackage" p ON p.id = m."packageId"
      WHERE m."machineId" = ${machineId} AND m."fixedVersion" IS NOT NULL
      GROUP BY 1
      ORDER BY critical DESC, high DESC, total DESC, name`,
    prisma.$queryRaw<Array<{ name: string; count: number }>>`
      SELECT coalesce(p."sourceName", p.name) AS name, count(DISTINCT m."cveId")::int AS count
      FROM "VulnerabilityMatch" m
      JOIN "VMPackage" p ON p.id = m."packageId"
      WHERE m."machineId" = ${machineId} AND m."fixedVersion" IS NULL
      GROUP BY 1
      ORDER BY 2 DESC, 1
      LIMIT ${TOP_UNFIXED}`,
    // Like the number in the summary: a CVE that can be fixed in one of its packages does not count here
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count
      FROM (
        SELECT 1 FROM "VulnerabilityMatch"
        WHERE "machineId" = ${machineId}
        GROUP BY "cveId"
        HAVING bool_and("fixedVersion" IS NULL)
      ) open_cves`,
    prisma.machine.findUnique({ where: { id: machineId }, select: { vulnCheck: true } }),
  ])

  return {
    sources: rows.map(({ versions, fixes, ...row }) => ({ ...row, version: newest(versions), fixedVersion: newest(fixes) })),
    unfixed: { total: total[0]?.count ?? 0, top: unfixed },
    restartPending: parseVulnCheck(machine?.vulnCheck)?.restartPending === true,
  }
}

async function loadPage(machineId: string, source: string, severity: string[], offset: number): Promise<VulnerabilityPage> {
  const filter = severity.length ? Prisma.sql`AND c.severity = ANY(${severity})` : Prisma.empty
  const rows = await prisma.$queryRaw<Array<VulnerabilityPage['vulnerabilities'][number]>>`
    SELECT c.id, c.severity, c.score, left(c.description, ${DESCRIPTION_MAX}::int) AS description, max(m."fixedVersion") AS "fixedVersion"
    FROM "VulnerabilityMatch" m
    JOIN "Cve" c ON c.id = m."cveId"
    JOIN "VMPackage" p ON p.id = m."packageId"
    WHERE m."machineId" = ${machineId} AND m."fixedVersion" IS NOT NULL
      AND coalesce(p."sourceName", p.name) = ${source} ${filter}
    GROUP BY c.id
    ORDER BY c.score DESC NULLS LAST, c.id DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${offset}`
  return {
    vulnerabilities: rows.slice(0, PAGE_SIZE),
    nextCursor: rows.length > PAGE_SIZE ? String(offset + PAGE_SIZE) : null,
  }
}
