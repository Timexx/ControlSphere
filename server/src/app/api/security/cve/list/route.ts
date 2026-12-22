import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardRole } from '@/lib/route-guards'
import { getAccessibleMachineIds } from '@/lib/authorization'

export const dynamic = 'force-dynamic'

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown']

/** CVEs found on machines the user may see, the most severe first. */
export async function GET(request: Request) {
  const guard = await guardRole('read')
  if (!guard.ok) return guard.response
  try {
    const params = new URL(request.url).searchParams

    const rawLimit = params.get('limit')
    const limit = rawLimit === null ? 50 : /^\d+$/.test(rawLimit) ? Number(rawLimit) : NaN
    if (!(limit >= 1 && limit <= 100)) {
      return NextResponse.json({ items: [], error: 'Invalid limit' }, { status: 400 })
    }
    const severity = params.get('severity')?.toLowerCase() ?? null
    if (severity !== null && !SEVERITIES.includes(severity)) {
      return NextResponse.json({ items: [], error: 'Invalid severity' }, { status: 400 })
    }
    const cursor = params.get('cursor') ?? '0'
    if (!/^\d{1,7}$/.test(cursor)) {
      return NextResponse.json({ items: [], error: 'Invalid cursor' }, { status: 400 })
    }

    const q = (params.get('q') ?? '').trim().slice(0, 100)
    const accessible = await getAccessibleMachineIds(guard.user.id, guard.user.role)
    const matches: Prisma.VulnerabilityMatchWhereInput = accessible === 'all' ? {} : { machineId: { in: accessible } }
    const where: Prisma.CveWhereInput = {
      matches: { some: matches },
      ...(severity !== null ? { severity } : {}),
      ...(q
        ? {
            OR: [
              { id: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } }
            ]
          }
        : {})
    }

    const [rows, total] = await Promise.all([
      prisma.cve.findMany({
        where,
        orderBy: [{ score: { sort: 'desc', nulls: 'last' } }, { publishedAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, severity: true, score: true, publishedAt: true, description: true,
          matches: { where: matches, select: { machineId: true, fixedVersion: true } }
        },
        skip: Number(cursor),
        take: limit + 1
      }),
      prisma.cve.count({ where })
    ])

    return NextResponse.json({
      items: rows.slice(0, limit).map(({ matches: found, description, ...cve }) => ({
        ...cve,
        description: description?.slice(0, 300) ?? null,
        machines: new Set(found.map((m) => m.machineId)).size,
        fixable: found.some((m) => m.fixedVersion !== null)
      })),
      nextCursor: rows.length > limit ? String(Number(cursor) + limit) : null,
      total
    })
  } catch (error) {
    console.error('Failed to fetch CVE list:', error)
    return NextResponse.json({ items: [], error: 'Failed to fetch CVEs' }, { status: 500 })
  }
}
