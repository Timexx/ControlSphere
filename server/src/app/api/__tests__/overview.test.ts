import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Pulse } from '@/types/overview'

const mocks = vi.hoisted(() => ({ session: vi.fn(), access: vi.fn(), query: vi.fn() }))

vi.mock('@/lib/auth', () => ({ getSession: mocks.session }))
vi.mock('@/lib/authorization', () => ({ getAccessibleMachineIds: mocks.access }))
vi.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: mocks.query } }))

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ now: new Date('2026-12-22T10:46:30Z') })
  mocks.session.mockResolvedValue({ user: { id: 'u1', role: 'user' } })
  mocks.query.mockReset().mockResolvedValue([
    { machineId: 'm1', bucket: new Date('2026-12-22T10:40:00Z'), cpu: 7, ram: 50, disk: 20 },
    { machineId: 'm1', bucket: new Date('2026-12-21T10:50:00Z'), cpu: 1, ram: 49, disk: 20 },
    { machineId: 'm1', bucket: new Date('2026-12-21T10:40:00Z'), cpu: 99, ram: 99, disk: 99 },
    { machineId: 'm2', bucket: new Date('2026-12-22T10:40:00Z'), cpu: 3, ram: 30, disk: 30 },
  ])
})

const load = async () => (await import('../overview/pulse/route')).GET()

describe('GET /api/overview/pulse', () => {
  it('has 24 hours that end with the current bucket and keeps gaps', async () => {
    mocks.access.mockResolvedValue('all')
    const pulse: Pulse = await (await load()).json()
    expect(pulse.start).toBe('2026-12-21T10:50:00.000Z')
    const [m1] = pulse.series
    expect(m1.cpu).toHaveLength(144)
    expect([m1.cpu[0], m1.cpu[1], m1.cpu[143]]).toEqual([1, null, 7])
    expect(m1.cpu).not.toContain(99)
  })

  it('only shows machines the user may see', async () => {
    mocks.access.mockResolvedValue(['m2'])
    const pulse: Pulse = await (await load()).json()
    expect(pulse.series.map((s) => s.machineId)).toEqual(['m2'])
  })

  it('needs a session', async () => {
    mocks.session.mockResolvedValue(null)
    expect((await load()).status).toBe(401)
    expect(mocks.query).not.toHaveBeenCalled()
  })
})
