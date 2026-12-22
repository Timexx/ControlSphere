import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({ guard: vi.fn(), queryRaw: vi.fn() }))

vi.mock('@/lib/route-guards', () => ({ guardMachineAccess: mocks.guard }))
vi.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: mocks.queryRaw } }))

import { GET } from '../machines/[id]/analytics/route'

const call = (query = '') =>
  GET(new NextRequest(`http://cs.local/api/test${query}`), { params: Promise.resolve({ id: 'm1' }) })

const lastQuery = () => {
  const [strings, ...values] = mocks.queryRaw.mock.calls[0]
  return { sql: (strings as string[]).join('?'), values }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date('2026-06-15T12:34:56.789Z') })
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1', role: 'admin' } })
  mocks.queryRaw.mockResolvedValue([])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET machine analytics', () => {
  it('reads raw values for 24h, starting on a point boundary', async () => {
    await call('?range=24h')
    const { sql, values } = lastQuery()
    expect(sql).toContain('FROM "Metric"\n')
    expect(values).toEqual([2, 'm1', '2026-06-14T12:34:00.000'])
  })

  it.each([
    ['7d', 5, 15, '2026-06-08T12:30:00.000'],
    ['30d', 60, 60, '2026-05-16T12:00:00.000'],
    ['90d', 60, 180, '2026-03-17T12:00:00.000'],
    ['1y', 1440, 1440, '2025-06-15T00:00:00.000'],
  ])('reads the rollup for %s', async (range, resolution, bucket, since) => {
    await call(`?range=${range}`)
    const { sql, values } = lastQuery()
    expect(sql).toContain('FROM "MetricRollup"')
    expect(values).toEqual([bucket, 'm1', resolution, since])
  })

  it.each(['', '?range=x', '?range=constructor'])('falls back to 7d for "%s"', async (query) => {
    const body = await (await call(query)).json()
    expect(body).toMatchObject({ rangeKey: '7d', rangeHours: 168, bucketMinutes: 15 })
    expect(lastQuery().values.slice(0, 3)).toEqual([15, 'm1', 5])
  })

  it('does not query without access', async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(mocks.guard).toHaveBeenCalledWith('m1', 'read')
    expect(mocks.queryRaw).not.toHaveBeenCalled()
  })

  it('returns the points and the total number of samples', async () => {
    const row = (time: string, samples: number) => ({
      timestamp: new Date(time), cpuUsage: 1.25, ramUsage: 50, diskUsage: 70.5, samples,
    })
    mocks.queryRaw.mockResolvedValue([row('2026-06-15T12:00:00Z', 60), row('2026-06-15T12:15:00Z', 12)])
    const point = { cpuUsage: 1.25, ramUsage: 50, diskUsage: 70.5 }
    expect(await (await call('?range=7d')).json()).toEqual({
      points: [
        { timestamp: '2026-06-15T12:00:00.000Z', ...point },
        { timestamp: '2026-06-15T12:15:00.000Z', ...point },
      ],
      bucketMinutes: 15,
      sampleCount: 72,
      rangeKey: '7d',
      rangeHours: 168,
    })
  })

  it('answers 200 for an empty window', async () => {
    const response = await call('?range=30d')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ points: [], sampleCount: 0 })
  })

  it('answers 500 when the query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.queryRaw.mockRejectedValue(new Error('down'))
    const response = await call()
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Failed to fetch analytics' })
  })
})
