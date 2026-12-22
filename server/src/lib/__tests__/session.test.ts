import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SignJWT } from 'jose'

const mocks = vi.hoisted(() => {
  const jar = new Map<string, string>()
  return {
    jar,
    findUnique: vi.fn(),
    cookieStore: {
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
      set: vi.fn((name: string, value: string, _options?: Record<string, unknown>) => {
        jar.set(name, value)
      }),
      delete: vi.fn((name: string) => {
        jar.delete(name)
      }),
    },
  }
})

vi.mock('next/headers', () => ({ cookies: async () => mocks.cookieStore }))
vi.mock('../prisma', () => ({ prisma: { user: { findUnique: mocks.findUnique } } }))

import { getSession, issueSessionCookie } from '../auth'
import { verifySessionToken } from '../session-token'
import { invalidateUserState } from '../user-state'

const SECRET = 'unit-test-jwt-secret-unit-test-jwt-secret'
process.env.JWT_SECRET = SECRET

const http = () => new Request('http://cs.local/')
let userCounter = 0
let user: { id: string; username: string; role: string }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.jar.clear()
  // the user state cache is global, so every test gets its own user
  user = { id: `session-user-${++userCounter}`, username: 'alice', role: 'user' }
  mocks.findUnique.mockResolvedValue({ role: 'user', active: true })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('issueSessionCookie', () => {
  it('keeps the role and a given sid', async () => {
    await issueSessionCookie({ ...user, role: 'admin' }, http(), 'sid-keep')
    const payload = await verifySessionToken(mocks.jar.get('session'))
    expect(payload?.sid).toBe('sid-keep')
    expect(payload?.user.role).toBe('admin')
  })

  it('starts a new session without a sid', async () => {
    const first = await issueSessionCookie(user, http())
    const second = await issueSessionCookie(user, http())
    expect(first.sid).not.toBe(second.sid)
  })

  it.each([
    ['plain http', new Request('http://cs.local/'), false],
    ['https', new Request('https://cs.local/'), true],
    ['an https proxy', new Request('http://cs.local/', { headers: { 'x-forwarded-proto': 'https' } }), true],
  ])('sets secure correctly for %s', async (_name, request, secure) => {
    await issueSessionCookie(user, request)
    expect(mocks.cookieStore.set.mock.calls[0][2]).toMatchObject({ secure, httpOnly: true, sameSite: 'lax' })
  })
})

describe('getSession', () => {
  it('takes the role from the database, not from the cookie', async () => {
    await issueSessionCookie(user, http())
    mocks.findUnique.mockResolvedValue({ role: 'viewer', active: true })
    expect((await getSession())?.user.role).toBe('viewer')
  })

  it('returns null and deletes the cookie for a deactivated user', async () => {
    await issueSessionCookie(user, http())
    mocks.findUnique.mockResolvedValue({ role: 'user', active: false })
    expect(await getSession()).toBeNull()
    expect(mocks.cookieStore.delete).toHaveBeenCalledWith('session')
  })

  it('rejects a token without sid', async () => {
    const token = await new SignJWT({ user })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode(SECRET))
    mocks.jar.set('session', token)
    expect(await getSession()).toBeNull()
  })

  it('caches the user state for 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await issueSessionCookie(user, http())
    await getSession()
    mocks.findUnique.mockResolvedValue({ role: 'admin', active: true })
    expect((await getSession())?.user.role).toBe('user')
    vi.setSystemTime(Date.now() + 30_001)
    expect((await getSession())?.user.role).toBe('admin')
  })

  it('applies changes at once after invalidateUserState', async () => {
    await issueSessionCookie(user, http())
    await getSession()
    mocks.findUnique.mockResolvedValue({ role: 'admin', active: true })
    invalidateUserState(user.id)
    expect((await getSession())?.user.role).toBe('admin')
  })
})
