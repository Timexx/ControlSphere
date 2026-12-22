import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'
import { escapeLike, parseLimit, parsePage, splitList } from '@/lib/pagination'

const ALL_LIMIT = 10000
const SEARCH_MAX = 100

// Display order: security updates, updates, everything else. Sorting by the
// status column itself would put update_available first.
const STATUS_BLOCKS: Prisma.StringFilter<'VMPackage'>[] = [
  { equals: 'security_update' },
  { equals: 'update_available' },
  { notIn: ['security_update', 'update_available'] },
]

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: machineId } = await params
  const guard = await guardMachineAccess(machineId, 'read')
  if (!guard.ok) return guard.response

  const searchParams = request.nextUrl.searchParams
  const all = searchParams.get('all') === 'true'
  const page = all ? 1 : parsePage(searchParams.get('page'), 1)
  const pageSize = all ? ALL_LIMIT : parseLimit(searchParams.get('pageSize'), 100, 500)
  if (page === null) return NextResponse.json({ error: 'Invalid page' }, { status: 400 })
  if (pageSize === null) return NextResponse.json({ error: 'Invalid pageSize' }, { status: 400 })

  const where: Prisma.VMPackageWhereInput = { machineId }
  const status = splitList(searchParams.get('status'))
  if (status.length) where.status = { in: status }
  const q = searchParams.get('q')?.trim().slice(0, SEARCH_MAX)
  if (q) {
    const match = { contains: escapeLike(q), mode: 'insensitive' as const }
    where.OR = [{ name: match }, { version: match }, { manager: match }, { status: match }]
  }

  try {
    const [matching, overall] = await Promise.all([
      prisma.vMPackage.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.vMPackage.groupBy({ by: ['status'], where: { machineId }, _count: { _all: true } }),
    ])

    const blockSizes = [0, 0, 0]
    for (const row of matching) {
      const block = row.status === 'security_update' ? 0 : row.status === 'update_available' ? 1 : 2
      blockSizes[block] += row._count._all
    }

    // Slice the requested page out of the three consecutive status blocks
    let skip = (page - 1) * pageSize
    let take = pageSize
    const queries = []
    for (let i = 0; i < STATUS_BLOCKS.length && take > 0; i++) {
      if (skip >= blockSizes[i]) {
        skip -= blockSizes[i]
        continue
      }
      const count = Math.min(take, blockSizes[i] - skip)
      queries.push(
        prisma.vMPackage.findMany({
          where: { AND: [where, { status: STATUS_BLOCKS[i] }] },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          skip,
          take: count,
          select: { id: true, name: true, version: true, manager: true, status: true },
        })
      )
      take -= count
      skip = 0
    }
    const packages = (await Promise.all(queries)).flat()

    const countOf = (status?: string) =>
      overall.reduce((sum, row) => (status && row.status !== status ? sum : sum + row._count._all), 0)

    return NextResponse.json({
      packages,
      pagination: {
        page,
        pageSize,
        total: blockSizes[0] + blockSizes[1] + blockSizes[2]
      },
      counts: {
        total: countOf(),
        updateAvailable: countOf('update_available'),
        securityUpdates: countOf('security_update')
      }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({
        packages: [],
        pagination: { page: 1, pageSize: 0, total: 0 },
        counts: { total: 0, updateAvailable: 0, securityUpdates: 0 },
        warning: `Database error (${error.code})`
      }, { status: 500 })
    }
    console.error('Error fetching VM packages:', error)
    return NextResponse.json(
      { error: 'Failed to fetch packages' },
      { status: 500 }
    )
  }
}
