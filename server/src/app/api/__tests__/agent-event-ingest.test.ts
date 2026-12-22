import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

interface Row {
  id: string
  machineId: string
  type: string
  severity: string
  message: string
  status: string
  fingerprint: string | null
  data: string
  createdAt: Date
  updatedAt: Date
}

const mocks = vi.hoisted(() => ({
  rows: [] as any[],
  findMany: vi.fn(),
  emitted: vi.fn(),
  machineUpdate: vi.fn(),
  requestMachine: vi.fn(),
  packages: [] as any[],
  deletedPackages: vi.fn(),
}))

/** The few Prisma filters these routes use. */
function matches(row: any, where: any): boolean {
  return Object.entries(where).every(([key, want]: [string, any]) => {
    if (key === 'OR') return want.some((w: any) => matches(row, w))
    if (key === 'AND') return want.every((w: any) => matches(row, w))
    const value = row[key] ?? null
    if (want === null || typeof want !== 'object') return value === want
    if ('in' in want) return want.in.includes(value)
    if (value === null) return false // as in SQL
    return 'notIn' in want ? !want.notIn.includes(value) : value !== want.not
  })
}

let nextId = 0
function insert(data: Partial<Row>): Row {
  const row = {
    id: `new-${++nextId}`,
    status: 'open',
    fingerprint: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  } as Row
  mocks.rows.push(row)
  return row
}

vi.mock('@/lib/prisma', () => {
  const none = async () => ({})
  return {
    prisma: {
      securityEvent: {
        findMany: mocks.findMany,
        create: async ({ data }: any) => insert(data),
        createManyAndReturn: async ({ data }: any) => data.map(insert),
        update: async ({ where, data }: any) => Object.assign(mocks.rows.find((r) => r.id === where.id), data),
        updateMany: async ({ where, data }: any) => {
          const hit = mocks.rows.filter((r) => matches(r, where))
          hit.forEach((r) => Object.assign(r, data))
          return { count: hit.length }
        },
      },
      packageScan: { create: async () => ({ id: 'scan-1' }), update: none },
      vMPackage: {
        groupBy: async () => [{ status: 'installed', _count: { _all: 7 } }],
        findMany: async () => mocks.packages,
        createMany: none,
        update: none,
        deleteMany: mocks.deletedPackages,
      },
      machine: { update: mocks.machineUpdate },
      $transaction: async (ops: any[]) => Promise.all(ops),
      scanProgressState: { deleteMany: none },
    },
  }
})
vi.mock('@/lib/agent-auth', () => ({ authenticateAgent: async () => ({ ok: true, machineId: 'm1' }) }))
vi.mock('@/lib/state-cache', () => ({ refreshSecurityCacheForMachine: vi.fn() }))
vi.mock('@/lib/realtime-events', () => ({
  realtimeEvents: { emitSecurityEvent: mocks.emitted, emitScanCompleted: vi.fn() },
}))
vi.mock('@/services/vulnerability-service', () => ({
  getVulnerabilityService: () => ({ requestMachine: mocks.requestMachine }),
}))

import { POST as postScan } from '../agent/scan/route'
import { POST as postEvents } from '../agent/security-events/route'

const HOUR = 60 * 60 * 1000

function send(handler: (req: NextRequest) => Promise<Response>, body: Record<string, unknown>) {
  return handler(
    new NextRequest('http://cs.local/api/agent', { method: 'POST', body: JSON.stringify({ machineId: 'm1', ...body }) }),
  )
}

const modified = (path: string) => ({ targetPath: path, message: `File modified: ${path}` })

function stored(data: Partial<Row>): Row {
  const old = new Date(Date.now() - 2 * HOUR)
  return insert({ machineId: 'm1', severity: 'high', data: '{}', createdAt: old, updatedAt: old, ...data })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.rows.length = 0
  mocks.packages.length = 0
  mocks.findMany.mockImplementation(async ({ where }: any) =>
    mocks.rows.filter((r) => matches(r, where)).sort((a, b) => b.createdAt - a.createdAt),
  )
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

describe('POST /api/agent/scan events', () => {
  it('asks the database only for the reported fingerprints', async () => {
    await send(postScan, { integrityFindings: [modified('/etc/hosts')] })
    const asked = mocks.findMany.mock.calls.flatMap(([args]) => args.where.fingerprint.in)
    expect(asked).toEqual(['integrity:/etc/hosts'])
    expect(mocks.findMany.mock.calls.every(([args]) => args.where.machineId === 'm1')).toBe(true)
  })

  it('stores a new finding once with its fingerprint, even if reported twice', async () => {
    const res = await send(postScan, { integrityFindings: [modified('/etc/hosts'), modified('/etc/hosts')] })
    expect((await res.json()).eventsRecorded).toBe(1)
    expect(mocks.rows).toHaveLength(1)
    expect(mocks.rows[0]).toMatchObject({ fingerprint: 'integrity:/etc/hosts', status: 'open', machineId: 'm1' })
    expect(mocks.emitted).toHaveBeenCalledTimes(1)
  })

  it('recognises an open finding for the same path although the message changed', async () => {
    const event = stored({ type: 'integrity', message: 'File modified: /etc/hosts', fingerprint: 'integrity:/etc/hosts' })
    const before = event.updatedAt
    await send(postScan, { integrityFindings: [{ targetPath: '/etc/hosts', message: 'File removed: /etc/hosts' }] })
    expect(mocks.rows).toHaveLength(1)
    expect(event.updatedAt.getTime()).toBeGreaterThan(before.getTime())
  })

  it('writes nothing for an unchanged finding that is recorded already', async () => {
    const recent = new Date(Date.now() - 60_000)
    const event = stored({
      type: 'integrity', message: 'File modified: /etc/hosts', fingerprint: 'integrity:/etc/hosts', updatedAt: recent,
    })
    await send(postScan, { integrityFindings: [modified('/etc/hosts')] })
    expect(event.updatedAt).toBe(recent)
    expect(mocks.rows).toHaveLength(1)
  })

  it('does not confuse /etc/passwd with /etc/passwd-', async () => {
    stored({ type: 'integrity', message: 'File modified: /etc/passwd-', fingerprint: 'integrity:/etc/passwd-' })
    await send(postScan, { integrityFindings: [modified('/etc/passwd')] })
    expect(mocks.rows.map((r) => r.fingerprint)).toEqual(['integrity:/etc/passwd-', 'integrity:/etc/passwd'])
  })

  it('keeps several drift findings of the same file apart', async () => {
    const drift = (key: string) => ({ targetPath: '/etc/ssh/sshd_config', message: `Config drift detected: ${key}` })
    await send(postScan, { configFindings: [drift('PermitRootLogin'), drift('PasswordAuthentication')] })
    await send(postScan, { configFindings: [drift('PermitRootLogin'), drift('PasswordAuthentication')] })
    expect(mocks.rows).toHaveLength(2)
  })

  it('reports a file again that changes after its event was closed', async () => {
    stored({ type: 'integrity', message: 'File modified: /etc/hosts', status: 'resolved', fingerprint: 'integrity:/etc/hosts' })
    await send(postScan, { integrityFindings: [modified('/etc/hosts')] })
    expect(mocks.rows.map((r) => r.status)).toEqual(['resolved', 'open'])
  })

  it('records package updates as harmless, whatever the path', async () => {
    await send(postScan, {
      integrityFindings: [{ kind: 'package', targetPath: 'package-update:2026-12-22T09:00:00Z', message: '3 files changed by package updates: ssh', severity: 'low' }],
    })
    expect(mocks.rows[0]).toMatchObject({ severity: 'low', status: 'open' })
  })

  describe('settings', () => {
    const root = { targetPath: '/etc/ssh/sshd_config', message: 'Config drift detected: PermitRootLogin = yes (expected: no)', severity: 'critical' }
    const ok = { config: { status: 'ok' } }

    it('stay accepted once their event was closed', async () => {
      stored({ type: 'drift', message: root.message, status: 'resolved', fingerprint: `drift:${root.message}`, resolvedBy: 'u1' } as any)
      await send(postScan, { configFindings: [root], checks: ok })
      expect(mocks.rows).toHaveLength(1)
      expect(mocks.rows[0].status).toBe('resolved')
    })

    it('close themselves when they are gone, and are news when they return', async () => {
      await send(postScan, { configFindings: [root], checks: ok })
      await send(postScan, { configFindings: [], checks: ok })
      expect(mocks.rows).toHaveLength(1)
      expect(mocks.rows[0]).toMatchObject({ status: 'resolved', resolvedBy: 'system' })
      await send(postScan, { configFindings: [root], checks: ok })
      expect(mocks.rows.map((r) => r.status)).toEqual(['resolved', 'open'])
    })

    it('are news again after an accepted one had disappeared', async () => {
      stored({ type: 'drift', message: root.message, status: 'resolved', fingerprint: `drift:${root.message}`, resolvedBy: 'u1' } as any)
      await send(postScan, { configFindings: [], checks: ok })
      await send(postScan, { configFindings: [root], checks: ok })
      expect(mocks.rows).toHaveLength(2)
    })

    it('stay open when the check failed or an older agent does not say', async () => {
      await send(postScan, { configFindings: [root], checks: ok })
      await send(postScan, { configFindings: [], checks: { config: { status: 'error' } } })
      await send(postScan, { configFindings: [] })
      expect(mocks.rows[0].status).toBe('open')
    })
  })

  it('keeps the packages when the agent could not read them', async () => {
    mocks.packages.push({ id: 'p1', name: 'openssl', arch: 'amd64' })
    const body = await (await send(postScan, { checks: { packages: { status: 'error', detail: 'locked' } } })).json()
    expect(mocks.deletedPackages).not.toHaveBeenCalled()
    expect(mocks.requestMachine).not.toHaveBeenCalled()
    expect(body.summary.total).toBe(7)
    const saved = JSON.parse(mocks.machineUpdate.mock.calls[0][0].data.securityChecks)
    expect(saved.packages).toMatchObject({ status: 'error', detail: 'locked' })
  })

  it('asks for a vulnerability check without waiting for it', async () => {
    await send(postScan, { packages: [{ name: 'openssl', version: '3.0', arch: 'amd64' }] })
    expect(mocks.requestMachine).toHaveBeenCalledWith('m1')
  })

  it('hashes very long paths so that the index accepts them', async () => {
    await send(postScan, { integrityFindings: [modified(`/etc/${'x'.repeat(4000)}`)] })
    expect(mocks.rows[0].fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/)
  })
})

describe('POST /api/agent/security-events', () => {
  const login = (attempts: number) => ({
    type: 'failed_auth',
    severity: 'high',
    message: `${attempts} attempts`,
    fingerprint: 'failed_auth:10.0.0.9',
    data: { source_ip: '10.0.0.9' },
  })

  it('creates once, then updates the same event', async () => {
    expect(await (await send(postEvents, { events: [login(3)] })).json()).toMatchObject({ created: 1, updated: 0 })
    expect(await (await send(postEvents, { events: [login(5)] })).json()).toMatchObject({ created: 0, updated: 1 })
    expect(mocks.rows).toHaveLength(1)
    expect(mocks.rows[0]).toMatchObject({ message: '5 attempts', fingerprint: 'failed_auth:10.0.0.9' })
  })

  it('finds events that the scan route created', async () => {
    await send(postScan, { events: [login(3)] })
    expect(await (await send(postEvents, { events: [login(4)] })).json()).toMatchObject({ created: 0, updated: 1 })
  })

  it('handles the same finding twice in one report', async () => {
    const body = await (await send(postEvents, { events: [login(3), login(4)] })).json()
    expect(body).toMatchObject({ created: 1, updated: 0 })
    expect(mocks.rows).toHaveLength(1)
    expect(mocks.rows[0].message).toBe('4 attempts')
  })

  it('leaves an acknowledged event alone while it gets no worse', async () => {
    const event = stored({ type: 'failed_auth', message: 'old', status: 'ack', fingerprint: 'failed_auth:10.0.0.9' })
    await send(postEvents, { events: [login(9)] })
    expect(event).toMatchObject({ status: 'ack', message: '9 attempts' })
    await send(postEvents, { events: [{ ...login(60), severity: 'critical' }] })
    expect(event).toMatchObject({ status: 'open', severity: 'critical' })
  })

  it('opens a new event when the attack goes on after the last one was closed', async () => {
    stored({ type: 'failed_auth', message: 'old', status: 'resolved', fingerprint: 'failed_auth:10.0.0.9' })
    expect(await (await send(postEvents, { events: [login(9)] })).json()).toMatchObject({ created: 1 })
    expect(mocks.emitted).toHaveBeenCalledTimes(1)
  })

  it('does not play down an open event', async () => {
    const event = stored({ type: 'failed_auth', message: 'old', severity: 'critical', fingerprint: 'failed_auth:10.0.0.9' })
    await send(postEvents, { events: [{ ...login(5), severity: 'medium' }] })
    expect(event.severity).toBe('critical')
  })

  it('keeps paths with spaces whole', async () => {
    await send(postEvents, { events: [{ type: 'integrity', severity: 'high', message: 'File modified: /etc/with space' }] })
    expect(mocks.rows[0].fingerprint).toBe('integrity:/etc/with space')
  })
})
