import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { AREA_ACTIONS } from '@/lib/audit-areas'
import { escapeLike, parseEnumList, parseLimit } from '@/lib/pagination'
import { prisma } from '@/lib/prisma'
import { guardRole } from '@/lib/route-guards'
import { AUDIT_AREAS, AUDIT_SEVERITIES, type AuditEntry, type AuditPage, type AuditSeverity } from '@/types/audit'

export const dynamic = 'force-dynamic'

const SEARCH_MAX = 100

const invalid = (field: string) => NextResponse.json({ error: `Invalid ${field}` }, { status: 400 })

function parseDate(raw: string | null): Date | null | undefined {
  if (raw === null) return undefined
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

function parseDetails(raw: string | null): AuditEntry['details'] {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : raw
  } catch {
    return raw
  }
}

/**
 * GET /api/audit-logs, admins only: it names all users and all machines.
 * Users see the history of their machines on the machine page.
 */
export async function GET(request: NextRequest) {
  const guard = await guardRole('admin')
  if (!guard.ok) return guard.response

  const params = request.nextUrl.searchParams
  const limit = parseLimit(params.get('limit'), 50, 200)
  if (limit === null) return invalid('limit')
  const areas = parseEnumList(params.get('area'), AUDIT_AREAS)
  if (areas === null) return invalid('area')
  const severities = parseEnumList(params.get('severity'), AUDIT_SEVERITIES)
  if (severities === null) return invalid('severity')
  const from = parseDate(params.get('from'))
  if (from === null) return invalid('from')
  const to = parseDate(params.get('to'))
  if (to === null) return invalid('to')
  const cursor = params.get('cursor')
  if (cursor !== null && !/^[\w-]{1,64}$/.test(cursor)) return invalid('cursor')

  const search = (params.get('q') ?? '').trim().slice(0, SEARCH_MAX)
  const contains = { contains: escapeLike(search), mode: 'insensitive' as const }
  const where: Prisma.AuditLogWhereInput = {
    ...(areas.length ? { action: { in: areas.flatMap((area) => AREA_ACTIONS[area]) } } : {}),
    // Some older entries say "warning"
    ...(severities.length ? { severity: { in: severities.flatMap((s) => (s === 'warn' ? ['warn', 'warning'] : [s])) } } : {}),
    ...(from || to ? { createdAt: { gte: from, lt: to } } : {}),
    ...(search
      ? { OR: [{ user: { username: contains } }, { machine: { hostname: contains } }, { machine: { ip: contains } }, { details: contains }] }
      : {}),
  }

  try {
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true, action: true, severity: true, createdAt: true, details: true,
          user: { select: { username: true } },
          machine: { select: { id: true, hostname: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ])
    const page = rows.slice(0, limit)
    return NextResponse.json({
      entries: page.map(({ user, severity, details, createdAt, ...row }) => ({
        ...row,
        createdAt: createdAt.toISOString(),
        severity: (severity === 'warning' ? 'warn' : severity) as AuditSeverity,
        username: user?.username ?? null,
        details: parseDetails(details),
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
      total,
    } satisfies AuditPage)
  } catch (error) {
    console.error('Error fetching audit logs:', error)
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 })
  }
}
