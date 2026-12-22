import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({ guard: vi.fn(), create: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() }))

vi.mock('@/lib/route-guards', () => ({ guardMachineAccess: mocks.guard }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    machine: { findUnique: async () => ({ id: 'm1' }) },
    machineLink: { create: mocks.create, updateMany: mocks.updateMany, findUnique: mocks.findUnique },
  },
}))

import { PATCH, POST } from '../machines/[id]/links/route'

const params = { params: Promise.resolve({ id: 'm1' }) }
const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/machines/m1/links', { method, body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1' } })
  mocks.create.mockImplementation(async ({ data }) => data)
  mocks.updateMany.mockResolvedValue({ count: 1 })
})

describe('machine links', () => {
  it.each([
    ['example.org/path', 'https://example.org/path'],
    ['192.168.10.5:3000', 'https://192.168.10.5:3000/'],
    ['wiki:8080/x', 'https://wiki:8080/x'],
    ['http://host.lan', 'http://host.lan/'],
  ])('accepts %s', async (url, stored) => {
    const res = await POST(request('POST', { title: 'App', url }), params)
    expect(res.status).toBe(200)
    expect(mocks.create.mock.calls[0][0].data.url).toBe(stored)
  })

  // A stored link is clicked by other users
  it.each(['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://host', 'https://'])(
    'refuses %s',
    async (url) => {
      expect((await POST(request('POST', { title: 'App', url }), params)).status).toBe(400)
      expect((await PATCH(request('PATCH', { linkId: 'l1', title: 'App', url }), params)).status).toBe(400)
      expect(mocks.create).not.toHaveBeenCalled()
      expect(mocks.updateMany).not.toHaveBeenCalled()
    },
  )

  it('changes only links of the machine the access was checked for', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 })
    const res = await PATCH(request('PATCH', { linkId: 'foreign', title: 'App', url: 'https://a.example' }), params)
    expect(res.status).toBe(404)
    expect(mocks.updateMany.mock.calls[0][0].where).toEqual({ id: 'foreign', machineId: 'm1' })
  })

  it('needs write access', async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) })
    expect((await PATCH(request('PATCH', { linkId: 'l1', title: 'App', url: 'https://a.example' }), params)).status).toBe(403)
    expect(mocks.guard).toHaveBeenCalledWith('m1', 'write')
    expect(mocks.updateMany).not.toHaveBeenCalled()
  })
})
