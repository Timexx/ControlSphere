import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ count: vi.fn(), create: vi.fn(), lock: vi.fn(), hash: vi.fn(), cookie: vi.fn() }))

vi.mock('@/lib/prisma', () => {
  const user = { count: mocks.count, create: mocks.create }
  return { prisma: { user, $transaction: (run: (tx: unknown) => unknown) => run({ user, $executeRaw: mocks.lock }) } }
})
vi.mock('@/lib/auth', () => ({ hashPassword: mocks.hash, issueSessionCookie: mocks.cookie }))

import { POST } from '../auth/setup/route'

const call = (body: unknown) => POST(new Request('http://localhost/api/auth/setup', { method: 'POST', body: JSON.stringify(body) }))
const valid = { username: 'admin', password: 'long enough' }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.count.mockResolvedValue(0)
  mocks.hash.mockResolvedValue('hash')
  mocks.create.mockResolvedValue({ id: 'u1', language: null })
})

describe('POST /api/auth/setup', () => {
  it('creates the first admin and signs in', async () => {
    expect((await call(valid)).status).toBe(200)
    expect(mocks.create).toHaveBeenCalledWith({ data: { username: 'admin', password: 'hash', role: 'admin' } })
    expect(mocks.cookie).toHaveBeenCalledOnce()
  })

  it.each([
    null, {}, { username: 'a' }, { username: ' ', password: 'long enough' }, { username: { contains: '' }, password: 'long enough' },
    { username: 'a', password: 'short' }, { username: 'a', password: 'x'.repeat(129) },
  ])('refuses %o', async (body) => {
    expect((await call(body)).status).toBe(400)
    expect(mocks.hash).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('is over once there is a user, also if a second request was faster', async () => {
    mocks.count.mockResolvedValue(1)
    expect((await call(valid)).status).toBe(400)
    expect(mocks.hash).not.toHaveBeenCalled()

    mocks.count.mockReset().mockResolvedValueOnce(0).mockResolvedValueOnce(1)
    expect((await call(valid)).status).toBe(400)
    expect(mocks.lock.mock.invocationCallOrder[0]).toBeLessThan(mocks.count.mock.invocationCallOrder[1])
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.cookie).not.toHaveBeenCalled()
  })
})
