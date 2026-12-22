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
  matches: [] as any[],
}))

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
          const hit = mocks.rows.filter((r) => where.id.in.includes(r.id))
          hit.forEach((r) => Object.assign(r, data))
          return { count: hit.length }
        },
      },
      packageScan: { create: async () => ({ id: 'scan-1' }), update: none },
      vMPackage: { groupBy: async () => [], findMany: async () => [] },
      scanProgressState: { deleteMany: none },
    },
  }
})
vi.mock('@/lib/agent-auth', () => ({ authenticateAgent: async () => ({ ok: true, machineId: 'm1' }) }))
vi.mock('@/lib/state-cache', () => ({ refreshSecurityCacheForMachine: vi.fn() }))
vi.mock('@/lib/realtime-events', () => ({
  realtimeEvents: { emitSecurityEvent: mocks.emitted, emitScanCompleted: vi.fn() },
}))
vi.mock('@/services/vulnerability-scanner', () => ({ scanPackages: async () => ({ matches: mocks.matches }) }))
vi.mock('@/services/cve-mirror', () => ({ triggerCveMirrorOnce: vi.fn() }))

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
  mocks.matches.length = 0
  mocks.findMany.mockImplementation(async ({ where }: any) =>
    mocks.rows
      .filter(
        (r) =>
          r.machineId === where.machineId &&
          where.fingerprint.in.includes(r.fingerprint) &&
          (!where.status || where.status.in.includes(r.status)),
      )
      .sort((a, b) => b.createdAt - a.createdAt),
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

  it('does not touch an integrity event within the cooldown', async () => {
    const recent = new Date(Date.now() - 60_000)
    const event = stored({ type: 'integrity', message: 'x', fingerprint: 'integrity:/etc/hosts', updatedAt: recent })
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

  it('updates a failed_auth event the user resolved, without reopening it', async () => {
    const event = stored({ type: 'failed_auth', message: 'old', status: 'resolved', fingerprint: 'failed_auth:10.0.0.9' })
    await send(postScan, {
      events: [{ type: 'failed_auth', severity: 'critical', message: '60 attempts', data: { source_ip: '10.0.0.9' } }],
    })
    expect(mocks.rows).toHaveLength(1)
    expect(event).toMatchObject({ status: 'resolved', message: '60 attempts', severity: 'critical' })
  })

  it('keeps one vulnerability summary and updates its text', async () => {
    mocks.matches.push({ severity: 'high' })
    await send(postScan, {})
    mocks.matches.push({ severity: 'critical' })
    await send(postScan, {})
    expect(mocks.rows).toHaveLength(1)
    expect(mocks.rows[0]).toMatchObject({
      severity: 'critical',
      message: 'Detected 1 critical and 1 high vulnerabilities',
    })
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
    expect(body).toMatchObject({ created: 1, updated: 1 })
    expect(mocks.rows).toHaveLength(1)
  })

  it('leaves closed events closed', async () => {
    const event = stored({ type: 'failed_auth', message: 'old', status: 'ack', fingerprint: 'failed_auth:10.0.0.9' })
    await send(postEvents, { events: [login(9)] })
    expect(event).toMatchObject({ status: 'ack', message: '9 attempts' })
  })
})
