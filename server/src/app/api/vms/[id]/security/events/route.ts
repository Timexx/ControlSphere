import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { escapeLike, parseEnumList, parseLimit } from '@/lib/pagination'

const STATUSES = ['open', 'ack', 'resolved'] as const
const SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'] as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  const search = request.nextUrl.searchParams
  const limit = parseLimit(search.get('limit'), 50, 100)
  const status = parseEnumList(search.get('status'), STATUSES)
  const severity = parseEnumList(search.get('severity'), SEVERITIES)
  if (limit === null) return NextResponse.json({ error: 'Invalid limit' }, { status: 400 })
  if (status === null) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  if (severity === null) return NextResponse.json({ error: 'Invalid severity' }, { status: 400 })

  const type = search.get('type')
  const prefix = search.get('prefix')
  const cursor = search.get('cursor')

  const where: Prisma.SecurityEventWhereInput = { machineId: id }
  if (status.length) where.status = { in: status }
  if (severity.length) where.severity = { in: severity }
  if (type) where.type = type
  if (prefix !== null) {
    where.OR = [{ message: prefix }, { message: { startsWith: `${escapeLike(prefix)}:` } }]
  }

  try {
    const rows = await prisma.securityEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, type: true, severity: true, message: true, status: true, createdAt: true },
    })
    const events = rows.slice(0, limit)

    return NextResponse.json({
      events,
      nextCursor: rows.length > limit ? events[events.length - 1].id : null,
    })
  } catch (error) {
    console.error('Error fetching VM security events:', error)
    return NextResponse.json({ error: 'Failed to fetch security events' }, { status: 500 })
  }
}
