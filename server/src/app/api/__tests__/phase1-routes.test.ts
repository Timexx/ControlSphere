import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => {
  const jar = new Map<string, string>()
  return {
    jar,
    cookieStore: {
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
      set: (name: string, value: string) => {
        jar.set(name, value)
      },
      delete: (name: string) => {
        jar.delete(name)
      },
    },
    findUser: vi.fn(),
    updateUser: vi.fn(),
    updateEvents: vi.fn(),
    upsertConfig: vi.fn(),
    audit: vi.fn(),
    canAccessMachine: vi.fn(),
    createJob: vi.fn(),
    getJob: vi.fn(),
  }
})

vi.mock('next/headers', () => ({ cookies: async () => mocks.cookieStore }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: mocks.findUser, update: mocks.updateUser },
    machine: { findUnique: vi.fn() },
    securityEvent: { updateMany: mocks.updateEvents },
    serverConfig: { upsert: mocks.upsertConfig },
  },
}))
// bcrypt is slow on purpose and not under test here
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  hashPassword: async (password: string) => `hash:${password}`,
  verifyPassword: async (password: string, hash: string) => hash === `hash:${password}`,
}))
vi.mock('@/lib/audit', () => ({
  createAuditEntry: mocks.audit,
  AuditActions: {
    LOGIN: 'LOGIN',
    LOGIN_FAILED: 'LOGIN_FAILED',
    USER_LOGIN_BLOCKED: 'USER_LOGIN_BLOCKED',
    STEP_UP_FAILED: 'STEP_UP_FAILED',
    STEP_UP_REQUIRED: 'STEP_UP_REQUIRED',
    MACHINE_ACCESS_DENIED: 'MACHINE_ACCESS_DENIED',
    BULK_JOB_CREATED: 'BULK_JOB_CREATED',
    BULK_PAGE_ACCESS: 'BULK_PAGE_ACCESS',
  },
}))
vi.mock('@/lib/authorization', () => ({ canAccessMachine: mocks.canAccessMachine }))
vi.mock('@/lib/orchestrator', () => ({
  orchestrator: { createJob: mocks.createJob, getJob: mocks.getJob },
}))
vi.mock('@/lib/state-cache', () => ({ refreshSecurityCacheForMachine: vi.fn() }))
vi.mock('@/lib/realtime-events', () => ({ realtimeEvents: { emitSecurityEventsResolved: vi.fn() } }))

import { POST as login } from '../auth/login/route'
import { DELETE as endStepUp, POST as stepUp } from '../auth/step-up/route'
import { GET as sessionTime } from '../auth/session-time/route'
import { POST as renewSession } from '../auth/renew-session/route'
import { POST as createJob } from '../jobs/route'
import { GET as getJob } from '../jobs/[id]/route'
import { PATCH as patchEvents } from '../vms/[id]/security/resolve/route'
import { POST as saveServerConfig } from '../server-config/route'
import { issueSessionCookie } from '@/lib/auth'
import { verifySessionToken } from '@/lib/session-token'
import { grantStepUp, hasStepUp } from '@/lib/session-state'
import { resetThrottle } from '@/lib/login-throttle'
import { invalidateUserState } from '@/lib/user-state'

process.env.JWT_SECRET = 'unit-test-jwt-secret-unit-test-jwt-secret'

function account(id: string, username: string, role: 'admin' | 'user', active = true) {
  return { id, username, role, active, language: 'de', password: 'hash:secret' }
}

const alice = account('r-alice', 'alice', 'user')
const root = account('r-root', 'root', 'admin')
const gone = account('r-gone', 'gone', 'user', false)
const users = [alice, root, gone]

let sid: string
let sidCounter = 0

beforeEach(() => {
  vi.clearAllMocks()
  mocks.jar.clear()
  resetThrottle()
  for (const u of users) invalidateUserState(u.id)
  sid = `route-sid-${++sidCounter}`
  mocks.findUser.mockImplementation(async ({ where }: { where: { id?: string; username?: string } }) =>
    users.find((u) => u.id === where.id || u.username === where.username) ?? null
  )
  mocks.canAccessMachine.mockResolvedValue(true)
})

function post(body: unknown, method = 'POST'): NextRequest {
  return new NextRequest('http://cs.local/api/test', {
    method,
    headers: { 'content-type': 'application/json', 'x-cs-client-ip': '10.0.0.1' },
    body: JSON.stringify(body),
  })
}

const params = (id: string) => ({ params: Promise.resolve({ id }) })

async function signIn(user: typeof alice) {
  await issueSessionCookie(user, new Request('http://cs.local/'), sid)
}

const auditEntries = () => mocks.audit.mock.calls.map((c) => c[0])

describe('POST /api/auth/login', () => {
  const attempt = (username: string, password: string) => login(post({ username, password }))

  it('answers a wrong password and an unknown user identically', async () => {
    const wrong = await attempt('alice', 'nope')
    const unknown = await attempt('typed-a-password-here', 'nope')
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(await unknown.json()).toEqual(await wrong.json())

    expect(auditEntries().map((e) => e.action)).toEqual(['LOGIN_FAILED', 'LOGIN_FAILED'])
    expect(JSON.stringify(auditEntries()[1])).not.toContain('typed-a-password-here')
  })

  it('answers the 6th attempt with 429 and Retry-After', async () => {
    for (let i = 0; i < 5; i++) expect((await attempt('alice', 'nope')).status).toBe(401)
    const blocked = await attempt('alice', 'secret')
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(mocks.jar.has('session')).toBe(false)
  })

  it('signs in and audits the login', async () => {
    const response = await attempt('alice', 'secret')
    expect(response.status).toBe(200)
    expect(mocks.jar.has('session')).toBe(true)
    expect(auditEntries()).toContainEqual(expect.objectContaining({ action: 'LOGIN', userId: alice.id }))
  })

  it('reveals a deactivated account only with the right password', async () => {
    expect((await attempt('gone', 'nope')).status).toBe(401)
    expect((await attempt('gone', 'secret')).status).toBe(403)
    expect(mocks.jar.has('session')).toBe(false)
  })
})

describe('POST /api/auth/step-up', () => {
  it('rejects a wrong password without granting', async () => {
    await signIn(alice)
    const response = await stepUp(post({ password: 'nope' }))
    expect(response.status).toBe(401)
    expect(auditEntries()).toContainEqual(expect.objectContaining({ action: 'STEP_UP_FAILED', userId: alice.id }))
    expect(hasStepUp(alice.id, sid)).toBe(false)
  })

  it('grants step-up for the right password', async () => {
    await signIn(alice)
    expect((await stepUp(post({ password: 'secret' }))).status).toBe(200)
    expect(hasStepUp(alice.id, sid)).toBe(true)
  })
})

describe('POST /api/auth/renew-session', () => {
  it('keeps role and sid', async () => {
    await signIn(root)
    expect((await renewSession(post({ password: 'secret' }))).status).toBe(200)
    const payload = await verifySessionToken(mocks.jar.get('session'))
    expect(payload?.sid).toBe(sid)
    expect(payload?.user.role).toBe('admin')
  })
})

describe('POST /api/jobs', () => {
  const job = { command: 'uptime', targetType: 'adhoc', machineIds: ['m1', 'm2'] }

  /** Behaves like the orchestrator: resolves the targets, then asks for authorization. */
  function resolveTo(...ids: string[]) {
    mocks.createJob.mockImplementation(async (payload: { authorizeTargets: (t: { id: string }[]) => Promise<void> }) => {
      await payload.authorizeTargets(ids.map((id) => ({ id })))
      return { id: 'job1', totalTargets: ids.length }
    })
  }

  beforeEach(async () => {
    await signIn(alice)
    mocks.canAccessMachine.mockImplementation(async (_u: string, _r: string, machineId: string) => machineId === 'm1')
  })

  it('requires step-up', async () => {
    const response = await createJob(post(job))
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe('step_up_required')
    expect(mocks.createJob).not.toHaveBeenCalled()
  })

  it.each([
    ['adhoc', job],
    ['group', { command: 'uptime', targetType: 'group', groupId: 'g1' }],
  ])('rejects %s targets the user has no access to', async (_name, body) => {
    grantStepUp(alice.id, sid)
    resolveTo('m1', 'm2')
    const response = await createJob(post(body))
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'machine_access_denied', machineIds: ['m2'] })
  })

  it('allows a dry run without step-up', async () => {
    resolveTo('m1')
    expect((await createJob(post({ ...job, dryRun: true }))).status).toBe(200)
  })

  it('still checks machine access on a dry run', async () => {
    resolveTo('m2')
    const response = await createJob(post({ ...job, dryRun: true }))
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe('machine_access_denied')
  })
})

describe('GET /api/jobs/[id]', () => {
  beforeEach(() => {
    mocks.getJob.mockResolvedValue({ id: 'job1', createdByUserId: null })
  })

  it.each([
    [alice, 403],
    [root, 200],
  ])('handles a job without creator for %o', async (user, status) => {
    await signIn(user)
    const response = await getJob(new NextRequest('http://cs.local/api/jobs/job1'), params('job1'))
    expect(response.status).toBe(status)
  })
})

describe('PATCH /api/vms/[id]/security/resolve', () => {
  const patch = (body: unknown) => patchEvents(post(body, 'PATCH'), params('m1'))

  beforeEach(async () => {
    await signIn(alice)
    mocks.updateEvents.mockResolvedValue({ count: 1 })
  })

  it.each([
    ['an empty list', { eventIds: [] }],
    ['no selection', {}],
  ])('rejects %s without touching events', async (_name, body) => {
    expect((await patch(body)).status).toBe(400)
    expect(mocks.updateEvents).not.toHaveBeenCalled()
  })

  it('accepts all: true', async () => {
    expect((await patch({ all: true })).status).toBe(200)
    expect(mocks.updateEvents).toHaveBeenCalledTimes(1)
  })

  it('limits the update to the listed events', async () => {
    expect((await patch({ eventIds: ['e1', 'e2'] })).status).toBe(200)
    expect(mocks.updateEvents.mock.calls[0][0].where).toEqual({ machineId: 'm1', id: { in: ['e1', 'e2'] } })
  })
})

describe('POST /api/server-config', () => {
  const save = () => saveServerConfig(post({ serverUrl: 'https://cs.example.com' }))

  beforeEach(() => {
    mocks.upsertConfig.mockResolvedValue({ serverUrl: 'https://cs.example.com' })
  })

  it('is forbidden for users', async () => {
    await signIn(alice)
    expect((await save()).status).toBe(403)
    expect(mocks.upsertConfig).not.toHaveBeenCalled()
  })

  it('is allowed for admins', async () => {
    await signIn(root)
    expect((await save()).status).toBe(200)
    expect(mocks.upsertConfig).toHaveBeenCalledTimes(1)
  })
})

describe('end of the password approval', () => {
  it('takes effect at once and only for this session', async () => {
    await issueSessionCookie(alice, new Request('http://localhost'), sid)
    grantStepUp(alice.id, sid)
    grantStepUp(alice.id, 'other-session')
    expect((await (await sessionTime()).json()).stepUpSeconds).toBeGreaterThan(290)

    expect((await endStepUp()).status).toBe(200)
    expect(hasStepUp(alice.id, sid)).toBe(false)
    expect(hasStepUp(alice.id, 'other-session')).toBe(true)
    expect((await (await sessionTime()).json()).stepUpSeconds).toBe(0)
  })

  it('needs a session', async () => {
    expect((await endStepUp()).status).toBe(401)
  })
})
