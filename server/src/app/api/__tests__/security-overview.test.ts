import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  accessible: vi.fn(),
  queryRaw: vi.fn(),
  groupPackages: vi.fn(),
  findCves: vi.fn(),
  countCves: vi.fn(),
  machines: [] as Array<Record<string, any>>,
}))

vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }))
vi.mock('@/lib/authorization', () => ({ getAccessibleMachineIds: mocks.accessible }))
vi.mock('@/lib/route-guards', () => ({ guardRole: async () => ({ ok: true }) }))
vi.mock('@/lib/state-cache', () => ({
  stateCache: { ready: true, getMachines: () => mocks.machines },
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: mocks.queryRaw,
    vMPackage: { groupBy: mocks.groupPackages },
    cve: { findMany: mocks.findCves, count: mocks.countCves },
  },
}))

import { GET as listCves } from '../security/cve/list/route'

let overview: () => Promise<Response>

const machine = (id: string) => ({
  id,
  hostname: `host-${id}`,
  status: 'online',
  openSecurityEvents: 0,
  highestSeverity: null,
})

beforeEach(async () => {
  vi.clearAllMocks()
  // A fresh route module means an empty cache
  vi.resetModules()
  overview = (await import('../security/overview/route')).GET
  mocks.machines = [machine('m1'), machine('m2')]
  mocks.getSession.mockResolvedValue({ user: { id: 'u1', role: 'admin' } })
  mocks.accessible.mockResolvedValue('all')
  mocks.queryRaw.mockImplementation(async (sql: TemplateStringsArray) =>
    sql.join('').includes('PackageScan')
      ? [
          { machineId: 'm1', createdAt: new Date('2026-01-01'), summary: '{"total":1}' },
          { machineId: 'm2', createdAt: new Date('2026-01-02'), summary: 'not json' },
        ]
      : [
          { machineId: 'm1', severity: 'critical', count: 2 },
          { machineId: 'm1', severity: 'unknown', count: 3 },
          { machineId: 'm2', severity: 'high', count: 1 },
        ]
  )
  mocks.groupPackages.mockResolvedValue([{ machineId: 'm2', _count: { _all: 4 } }])
})

const items = async () => (await (await overview()).json()).items as Array<Record<string, any>>
const ids = async () => (await items()).map((i) => i.machineId)

describe('GET /api/security/overview', () => {
  it('rejects requests without a session', async () => {
    mocks.getSession.mockResolvedValue(null)
    expect((await overview()).status).toBe(401)
    expect(mocks.queryRaw).not.toHaveBeenCalled()
  })

  it('builds counts and summaries', async () => {
    const [m1, m2] = await items()
    expect(m1.summary).toEqual({ total: 1 })
    expect(m1.vulnerabilities).toEqual({ critical: 2, high: 0, medium: 0, low: 3, total: 5 })
    expect(m2.summary).toBe('not json')
    expect(m2.securityUpdates).toBe(4)
  })

  it('filters per user although the cache holds all machines', async () => {
    expect(await ids()).toEqual(['m1', 'm2'])
    mocks.accessible.mockResolvedValue(['m2'])
    expect(await ids()).toEqual(['m2'])
    mocks.accessible.mockResolvedValue([])
    expect(await ids()).toEqual([])
    expect(mocks.groupPackages).toHaveBeenCalledTimes(1)
  })

  it('does not let a restricted user narrow the cache for an admin', async () => {
    mocks.accessible.mockResolvedValue(['m1'])
    expect(await ids()).toEqual(['m1'])
    mocks.accessible.mockResolvedValue('all')
    expect(await ids()).toEqual(['m1', 'm2'])
  })

  it('reads open events live', async () => {
    expect((await items())[0].openEvents).toBe(0)
    mocks.machines[0].openSecurityEvents = 2
    mocks.machines[0].highestSeverity = 'high'
    const [m1] = await items()
    expect(m1.openEvents).toBe(2)
    expect(m1.securityStatus).toBe('critical')
  })

  it('answers but does not cache when one part fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.groupPackages.mockRejectedValueOnce(new Error('db down'))
    const [, failed] = await items()
    expect(failed.securityUpdates).toBe(0)
    expect(failed.vulnerabilities.high).toBe(1)
    const [, retried] = await items()
    expect(retried.securityUpdates).toBe(4)
    expect(mocks.groupPackages).toHaveBeenCalledTimes(2)
    log.mockRestore()
  })
})

describe('GET /api/security/cve/list', () => {
  const list = (query = '') => listCves(new Request(`http://cs.local/api/security/cve/list${query}`))
  const cve = (id: string) => ({
    id,
    severity: 'high',
    score: 7,
    publishedAt: new Date('2026-01-01'),
    description: 'x'.repeat(500),
  })

  it.each(['?limit=0', '?limit=101', '?limit=abc', '?severity=urgent'])('rejects %s', async (query) => {
    expect((await list(query)).status).toBe(400)
    expect(mocks.findCves).not.toHaveBeenCalled()
  })

  it('pages with a cursor, truncates and never selects affected', async () => {
    mocks.findCves.mockResolvedValue([cve('CVE-3'), cve('CVE-2'), cve('CVE-1')])
    mocks.countCves.mockResolvedValue(9)
    const body = await (await list('?limit=2&cursor=CVE-4')).json()
    expect(body.items.map((i: { id: string }) => i.id)).toEqual(['CVE-3', 'CVE-2'])
    expect(body.items[0].description).toHaveLength(300)
    expect(body.nextCursor).toBe('CVE-2')
    expect(body.total).toBe(9)
    const args = mocks.findCves.mock.calls[0][0]
    expect(args.take).toBe(3)
    expect(args.cursor).toEqual({ id: 'CVE-4' })
    expect(args.skip).toBe(1)
    expect(args.select).toBeDefined()
    expect(args.select.affected).toBeUndefined()
  })

  it('has no next cursor on the last page', async () => {
    mocks.findCves.mockResolvedValue([cve('CVE-1')])
    mocks.countCves.mockResolvedValue(1)
    expect((await (await list()).json()).nextCursor).toBeNull()
  })
})
