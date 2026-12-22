import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({ guard: vi.fn(), findMany: vi.fn(), count: vi.fn() }))

vi.mock('@/lib/route-guards', () => ({ guardRole: mocks.guard }))
vi.mock('@/lib/prisma', () => ({ prisma: { auditLog: { findMany: mocks.findMany, count: mocks.count } } }))

import { GET } from '../audit-logs/route'

const call = (query = '') => GET(new NextRequest(`http://localhost/api/audit-logs${query}`))
const row = (id: string, extra = {}) => ({
  id, action: 'LOGIN', severity: 'info', createdAt: new Date('2026-12-22T10:00:00Z'), details: null,
  user: { username: 'alice' }, machine: null, ...extra,
})

beforeEach(() => {
  vi.resetAllMocks()
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1', role: 'admin' } })
  mocks.findMany.mockResolvedValue([])
  mocks.count.mockResolvedValue(0)
})

describe('GET /api/audit-logs', () => {
  it('is only for admins', async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(mocks.guard).toHaveBeenCalledWith('admin')
    expect(mocks.findMany).not.toHaveBeenCalled()
  })

  it.each(['?limit=0', '?limit=5000', '?area=x', '?severity=x', '?from=x', '?to=x', '?cursor=%27%20OR'])('refuses %s', async (query) => {
    expect((await call(query)).status).toBe(400)
    expect(mocks.findMany).not.toHaveBeenCalled()
  })

  it('searches names instead of ids and takes wildcards literally', async () => {
    await call('?q=100%25_x')
    const { OR } = mocks.findMany.mock.calls[0][0].where
    expect(OR[0]).toEqual({ user: { username: { contains: '100\\%\\_x', mode: 'insensitive' } } })
    expect(OR[1].machine.hostname.contains).toBe('100\\%\\_x')
  })

  it('pages with a cursor and reads the details', async () => {
    mocks.findMany.mockResolvedValue([
      row('a', { details: '{"command":"uptime"}', severity: 'warning' }),
      row('b', { details: 'plain text', user: null }),
      row('c'),
    ])
    mocks.count.mockResolvedValue(9)
    const body = await (await call('?limit=2&cursor=z')).json()
    expect(mocks.findMany.mock.calls[0][0]).toMatchObject({ take: 3, cursor: { id: 'z' }, skip: 1 })
    expect(body).toMatchObject({ nextCursor: 'b', total: 9 })
    expect(body.entries).toHaveLength(2)
    expect(body.entries[0]).toMatchObject({ severity: 'warn', details: { command: 'uptime' }, username: 'alice' })
    expect(body.entries[1]).toMatchObject({ username: null, details: 'plain text' })
  })
})
