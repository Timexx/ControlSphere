import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardRole } from '@/lib/route-guards'

export const dynamic = 'force-dynamic'

const SEVERITIES = ['critical', 'high', 'medium', 'low']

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

    const severity = params.get('severity')
    if (severity !== null && !SEVERITIES.includes(severity.toLowerCase())) {
      return NextResponse.json({ items: [], error: 'Invalid severity' }, { status: 400 })
    }

    const q = (params.get('q') ?? '').trim().slice(0, 100)
    const cursor = params.get('cursor')

    const where: Prisma.CveWhereInput = {
      ...(severity !== null ? { severity: { equals: severity, mode: 'insensitive' } } : {}),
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
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        // `affected` is a large JSON payload the list never shows
        select: { id: true, severity: true, score: true, publishedAt: true, description: true },
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
      }),
      prisma.cve.count({ where })
    ])

    const items = rows.slice(0, limit).map((row) => ({
      ...row,
      description: row.description?.slice(0, 300) ?? null
    }))

    return NextResponse.json({
      items,
      nextCursor: rows.length > limit ? items[items.length - 1].id : null,
      total
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json(
        { items: [], error: `Database error (${error.code})` },
        { status: 500 }
      )
    }
    console.error('Failed to fetch CVE list:', error)
    return NextResponse.json(
      { items: [], error: 'Failed to fetch CVEs' },
      { status: 500 }
    )
  }
}
