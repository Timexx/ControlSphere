import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  guard: vi.fn(),
  eventFindMany: vi.fn(),
  eventGroupBy: vi.fn(),
  matchFindMany: vi.fn(),
  packageFindMany: vi.fn(),
  packageGroupBy: vi.fn(),
  scanFindFirst: vi.fn(),
  queryRaw: vi.fn(),
  machine: vi.fn(),
}))

vi.mock('@/lib/route-guards', () => ({ guardMachineAccess: mocks.guard }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    securityEvent: { findMany: mocks.eventFindMany, groupBy: mocks.eventGroupBy },
    vulnerabilityMatch: { findMany: mocks.matchFindMany },
    vMPackage: { findMany: mocks.packageFindMany, groupBy: mocks.packageGroupBy },
    packageScan: { findFirst: mocks.scanFindFirst },
    $queryRaw: mocks.queryRaw,
    machine: { findUnique: mocks.machine },
  },
}))

import { GET as getEvents } from '../vms/[id]/security/events/route'
import { GET as getGroups } from '../vms/[id]/security/events/groups/route'
import { GET as getSummary } from '../vms/[id]/security/summary/route'
import { GET as getVulnerabilities } from '../vms/[id]/vulnerabilities/route'
import { GET as getPackages } from '../vms/[id]/packages/route'

type Handler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>

const call = (handler: Handler, query = '') =>
  handler(new NextRequest(`http://cs.local/api/test${query}`), { params: Promise.resolve({ id: 'm1' }) })

const eventRow = (id: string) => ({
  id,
  type: 'integrity',
  severity: 'high',
  message: 'File changed: /etc/passwd',
  status: 'open',
  createdAt: new Date('2026-01-01T00:00:00Z'),
})

beforeEach(() => {
  vi.resetAllMocks()
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1', role: 'admin' } })
  mocks.eventFindMany.mockResolvedValue([])
  mocks.eventGroupBy.mockResolvedValue([])
  mocks.matchFindMany.mockResolvedValue([])
  mocks.packageFindMany.mockResolvedValue([])
  mocks.packageGroupBy.mockResolvedValue([])
  mocks.scanFindFirst.mockResolvedValue(null)
  mocks.queryRaw.mockResolvedValue([])
})

describe('access guard', () => {
  it.each([
    ['events', getEvents],
    ['groups', getGroups],
    ['summary', getSummary],
    ['vulnerabilities', getVulnerabilities],
    ['packages', getPackages],
  ] as [string, Handler][])('%s returns the guard response without querying', async (_name, handler) => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) })
    const response = await call(handler, '?limit=0')
    expect(response.status).toBe(403)
    for (const [name, mock] of Object.entries(mocks)) {
      if (name !== 'guard') expect(mock).not.toHaveBeenCalled()
    }
  })
})

describe('parameter validation', () => {
  it.each([
    [getEvents, '?limit=0'],
    [getEvents, '?limit=101'],
    [getEvents, '?limit=abc'],
    [getEvents, '?status=open,closed'],
    [getEvents, '?severity=urgent'],
    [getVulnerabilities, '?limit=201'],
    [getVulnerabilities, '?severity=urgent'],
    [getPackages, '?page=0'],
    [getPackages, '?page=1.5'],
    [getPackages, '?pageSize=501'],
  ] as [Handler, string][])('%# answers 400', async (handler, query) => {
    expect((await call(handler, query)).status).toBe(400)
    expect(mocks.eventFindMany).not.toHaveBeenCalled()
    expect(mocks.matchFindMany).not.toHaveBeenCalled()
    expect(mocks.packageGroupBy).not.toHaveBeenCalled()
  })
})

describe('GET security/events', () => {
  it('returns a cursor when there is one row more than the limit', async () => {
    mocks.eventFindMany.mockResolvedValue([eventRow('a'), eventRow('b'), eventRow('c')])
    const body = await (await call(getEvents, '?limit=2')).json()
    expect(body.events.map((e: { id: string }) => e.id)).toEqual(['a', 'b'])
    expect(body.nextCursor).toBe('b')
    expect(mocks.eventFindMany.mock.calls[0][0].take).toBe(3)
  })

  it('returns no cursor on the last page', async () => {
    mocks.eventFindMany.mockResolvedValue([eventRow('c')])
    const body = await (await call(getEvents, '?limit=2&cursor=b')).json()
    expect(body.nextCursor).toBeNull()
    expect(mocks.eventFindMany.mock.calls[0][0]).toMatchObject({ cursor: { id: 'b' }, skip: 1 })
  })

  it('always filters by machine and never selects data', async () => {
    await call(getEvents, '?status=open,ack&severity=high&type=integrity')
    const args = mocks.eventFindMany.mock.calls[0][0]
    expect(args.where).toMatchObject({ machineId: 'm1', status: { in: ['open', 'ack'] }, type: 'integrity' })
    expect(args.select).not.toHaveProperty('data')
  })

  it('escapes LIKE wildcards in the prefix', async () => {
    await call(getEvents, `?prefix=${encodeURIComponent('a_b%c\\d')}`)
    expect(mocks.eventFindMany.mock.calls[0][0].where.OR).toEqual([
      { message: 'a_b%c\\d' },
      { message: { startsWith: 'a\\_b\\%c\\\\d:' } },
    ])
  })
})

describe('GET security/summary', () => {
  it('sums open events, picks the highest severity and counts vulnerabilities', async () => {
    mocks.eventGroupBy.mockResolvedValue([
      { machineId: 'm1', severity: 'medium', _count: { _all: 5 } },
      { machineId: 'm1', severity: 'high', _count: { _all: 2 } },
    ])
    mocks.queryRaw.mockResolvedValue([
      { machineId: 'm1', severity: 'critical', fixable: true, count: 1 },
      { machineId: 'm1', severity: 'unknown', fixable: true, count: 3 },
      { machineId: 'm1', severity: 'low', fixable: false, count: 1 },
    ])
    mocks.machine.mockResolvedValue({
      securityChecks: null,
      vulnCheck: JSON.stringify({ status: 'ok', at: new Date().toISOString(), restartPending: true }),
    })
    mocks.scanFindFirst.mockResolvedValue({ createdAt: new Date('2026-01-01T00:00:00Z'), summary: '{"updates":4}' })
    const body = await (await call(getSummary)).json()
    expect(body.openEvents).toBe(7)
    expect(body.highestSeverity).toBe('high')
    expect(body.vulnerabilities).toEqual({ critical: 1, high: 0, medium: 0, low: 0, unknown: 3, total: 4, unfixed: 1 })
    expect(body.lastScan).toMatchObject({ updates: 4, securityUpdates: 0 })
    expect(body).toMatchObject({ securityStatus: 'critical', restartPending: true })
    expect(mocks.eventGroupBy.mock.calls[0][0].where).toMatchObject({
      machineId: { in: ['m1'] }, severity: { in: ['medium', 'high', 'critical'] },
    })
  })

  it('has no highest severity without open events and survives a broken scan summary', async () => {
    mocks.scanFindFirst.mockResolvedValue({ createdAt: new Date(), summary: '{broken' })
    const body = await (await call(getSummary)).json()
    expect(body.highestSeverity).toBeNull()
    expect(body.securityStatus).toBe('unknown') // no check has reported yet
    expect(body.lastScan).toMatchObject({ updates: 0, securityUpdates: 0 })
  })
})

describe('GET vulnerabilities', () => {
  const match = (id: string) => ({
    id,
    cveId: `CVE-${id}`,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    cve: { severity: 'HIGH', score: 8, description: 'x'.repeat(500) },
    package: { name: 'openssl', version: '3.0' },
  })

  it('pages, truncates descriptions and counts all matches', async () => {
    mocks.matchFindMany.mockResolvedValue([match('1'), match('2')])
    mocks.queryRaw.mockResolvedValue([{ machineId: 'm1', severity: 'high', fixable: true, count: 2 }])
    const body = await (await call(getVulnerabilities, '?limit=1')).json()
    expect(body.vulnerabilities).toHaveLength(1)
    expect(body.vulnerabilities[0]).toMatchObject({ severity: 'high', packageName: 'openssl' })
    expect(body.vulnerabilities[0].description).toHaveLength(300)
    expect(body.nextCursor).toBe('1')
    expect(body.total).toBe(2)
    expect(body.counts).toEqual({ critical: 0, high: 2, medium: 0, low: 0, unknown: 0 })
    const args = mocks.matchFindMany.mock.calls[0][0]
    expect(args.where).toEqual({ machineId: 'm1', fixedVersion: { not: null } })
    expect(args.select.cve.select).not.toHaveProperty('affected')
  })

  it('lists the ones without a fix, or those of one package', async () => {
    await call(getVulnerabilities, '?fix=none&package=p1&severity=unknown&cursor=50')
    expect(mocks.matchFindMany.mock.calls[0][0]).toMatchObject({
      where: { machineId: 'm1', fixedVersion: null, packageId: 'p1', cve: { severity: { in: ['unknown'] } } },
      skip: 50,
    })
    expect((await call(getVulnerabilities, '?fix=maybe')).status).toBe(400)
    expect((await call(getVulnerabilities, '?cursor=x')).status).toBe(400)
  })
})

describe('GET packages', () => {
  const rows = [
    { status: 'security_update', _count: { _all: 1 } },
    { status: 'update_available', _count: { _all: 2 } },
    { status: 'installed', _count: { _all: 200 } },
  ]

  it('defaults to 100 rows, security updates first', async () => {
    mocks.packageGroupBy.mockResolvedValue(rows)
    const body = await (await call(getPackages)).json()
    expect(body.pagination).toEqual({ page: 1, pageSize: 100, total: 203 })
    expect(body.counts).toEqual({ total: 203, updateAvailable: 2, securityUpdates: 1 })
    const queries = mocks.packageFindMany.mock.calls.map((c) => c[0])
    expect(queries.map((q) => q.take)).toEqual([1, 2, 97])
    expect(queries[0].where.AND[0].machineId).toBe('m1')
  })

  it('offsets into the remaining block on later pages', async () => {
    mocks.packageGroupBy.mockResolvedValue(rows)
    await call(getPackages, '?page=2')
    expect(mocks.packageFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.packageFindMany.mock.calls[0][0]).toMatchObject({ skip: 97, take: 100 })
  })

  it('accepts a status list and escapes the search term', async () => {
    await call(getPackages, '?status=security_update,update_available&q=lib_')
    const where = mocks.packageGroupBy.mock.calls[0][0].where
    expect(where.status).toEqual({ in: ['security_update', 'update_available'] })
    expect(where.OR[0]).toEqual({ name: { contains: 'lib\\_', mode: 'insensitive' } })
  })
})
