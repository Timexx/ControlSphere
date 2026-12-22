import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { IncomingMessage } from 'http'
import { createWebSocketSessionAuth } from '../WebSocketSessionAuth'
import { signSessionToken } from '../../../lib/session-token'
import { revokeSession } from '../../../lib/session-state'

process.env.JWT_SECRET = 'unit-test-jwt-secret-unit-test-jwt-secret'

const user = { id: 'u1', username: 'alice', role: 'user' as const }
let sidCounter = 0

function upgrade(headers: Record<string, string>, url = '/ws/web'): IncomingMessage {
  return { url, headers: { host: 'cs.local:3000', origin: 'http://cs.local:3000', ...headers } } as unknown as IncomingMessage
}

describe('WebSocketSessionAuth', () => {
  const getServerUrl = vi.fn<() => Promise<string | null>>()
  const auth = createWebSocketSessionAuth(getServerUrl)
  let sid: string
  let token: string
  let exp: number

  beforeEach(async () => {
    getServerUrl.mockResolvedValue(null)
    sid = `ws-sid-${++sidCounter}`
    ;({ token, exp } = await signSessionToken(user, sid))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const cookie = () => `other=1; session=${token}`

  it('accepts a valid cookie from a matching origin', async () => {
    expect(await auth(upgrade({ cookie: cookie() }))).toEqual({ ok: true, context: { userId: 'u1', sid, exp } })
  })

  it('accepts the origin of the configured server URL', async () => {
    getServerUrl.mockResolvedValue('https://control.example.com')
    const result = await auth(upgrade({ cookie: cookie(), origin: 'https://control.example.com' }))
    expect(result.ok).toBe(true)
  })

  it('rejects a foreign origin with 403', async () => {
    getServerUrl.mockResolvedValue('https://control.example.com')
    const result = await auth(upgrade({ cookie: cookie(), origin: 'https://evil.example.com' }))
    expect(result).toMatchObject({ ok: false, status: 403 })
  })

  it('rejects a missing origin with 403', async () => {
    const result = await auth(upgrade({ cookie: cookie(), origin: '' }))
    expect(result).toMatchObject({ ok: false, status: 403 })
  })

  it('rejects a missing or invalid cookie with 401', async () => {
    expect(await auth(upgrade({}))).toMatchObject({ ok: false, status: 401 })
    expect(await auth(upgrade({ cookie: 'session=not-a-token' }))).toMatchObject({ ok: false, status: 401 })
  })

  it('rejects an expired cookie with 401', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 31 * 60_000)
    expect(await auth(upgrade({ cookie: cookie() }))).toMatchObject({ ok: false, status: 401 })
  })

  it('rejects a logged out session with 401', async () => {
    revokeSession(sid)
    expect(await auth(upgrade({ cookie: cookie() }))).toMatchObject({ ok: false, status: 401 })
  })

  it('ignores a token in the query string', async () => {
    const result = await auth(upgrade({}, `/ws/web?token=${token}`))
    expect(result).toMatchObject({ ok: false, status: 401 })
  })
})
