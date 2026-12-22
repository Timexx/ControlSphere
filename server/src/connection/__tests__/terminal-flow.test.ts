import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'events'

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  canAccessMachine: vi.fn(),
  getAccessibleMachineIds: vi.fn(),
  auditCreate: vi.fn(),
  findMachine: vi.fn(),
}))

vi.mock('../../lib/prisma', () => ({
  prisma: { user: { findUnique: mocks.findUser } },
}))
vi.mock('../../lib/authorization', () => ({
  canAccessMachine: mocks.canAccessMachine,
  getAccessibleMachineIds: mocks.getAccessibleMachineIds,
}))

import { WebClientConnectionManager } from '../WebClientConnectionManager'
import { ConnectionRegistry } from '../ConnectionRegistry'
import { SecureRemoteTerminalService } from '../../domain/services/SecureRemoteTerminalService'
import { SecretEncryptionService } from '../../infrastructure/crypto/SecretEncryptionService'
import { grantStepUp } from '../../lib/session-state'

const JWT_SECRET = 'unit-test-jwt-secret-unit-test-jwt-secret'
const MINUTE = 60_000

function fakeSocket(): any {
  const s: any = new EventEmitter()
  s.readyState = 1
  s.send = vi.fn()
  s.close = vi.fn()
  return s
}

const messages = (ws: any): any[] => ws.send.mock.calls.map((c: any[]) => JSON.parse(c[0]))
/** setImmediate stays real: lets all queued messages run without moving the clock. */
const flush = () => new Promise((r) => setImmediate(r))

let sidCounter = 0

describe('terminal flow', () => {
  let manager: WebClientConnectionManager
  let registry: ConnectionRegistry
  let agentWs: any
  let browser: any
  let sessionId: string
  const logger: any = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
    vi.clearAllMocks()
    vi.stubEnv('SESSION_TOKEN_SECRET', 's'.repeat(64))
    const sid = `terminal-sid-${++sidCounter}`
    mocks.findUser.mockResolvedValue({ role: 'user', active: true, username: 'alice' })
    mocks.canAccessMachine.mockResolvedValue(true)
    mocks.getAccessibleMachineIds.mockResolvedValue(['m1'])
    mocks.auditCreate.mockResolvedValue({})
    mocks.findMachine.mockResolvedValue({ secretKey: new SecretEncryptionService(JWT_SECRET).encrypt('c'.repeat(64)) })
    const prisma: any = {
      user: { findUnique: mocks.findUser },
      auditLog: { create: mocks.auditCreate },
      machine: { findUnique: mocks.findMachine },
    }
    registry = new ConnectionRegistry()
    agentWs = fakeSocket()
    registry.setMachine('m1', agentWs)
    manager = new WebClientConnectionManager(
      prisma, registry, vi.fn(), async () => JWT_SECRET, logger, new SecureRemoteTerminalService(prisma, logger)
    )

    grantStepUp('u1', sid)
    browser = fakeSocket()
    // The login outlives the longest terminal session
    await manager.handleConnection(browser, { userId: 'u1', sid, exp: Math.floor(Date.now() / 1000) + 10 * 3600 })
    send({ type: 'spawn_terminal', machineId: 'm1', requestId: 'req-1' })
    await vi.waitFor(() => expect(browser.send).toHaveBeenCalled())
    sessionId = messages(browser)[0].sessionId
  })

  afterEach(() => {
    manager.dispose()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  function send(msg: any) {
    browser.emit('message', Buffer.from(JSON.stringify(msg)))
  }

  const input = (data: string) => send({ type: 'terminal_input', machineId: 'm1', sessionId, data })
  const toAgent = (type: string) => messages(agentWs).filter((m) => m.type === type)
  const typed = () => toAgent('terminal_stdin').map((m) => JSON.parse(m.data.payload).data).join('')
  const exits = () => messages(browser).filter((m) => m.type === 'terminal_exit')

  async function typeAfter(ms: number, data = 'x') {
    await vi.advanceTimersByTimeAsync(ms)
    input(data)
    await flush()
  }

  it('returns the requestId with the new session', () => {
    expect(messages(browser)[0]).toEqual({
      type: 'terminal_session_created', sessionId, machineId: 'm1', requestId: 'req-1',
    })
    const [shell, ...more] = toAgent('spawn_shell')
    expect(more).toEqual([])
    expect(shell.data).toMatchObject({ sessionId, machineId: 'm1', payload: JSON.stringify({ sessionId }) })
    expect(shell.data.hmac).toMatch(/^[0-9a-f]{64}$/)
  })

  it('lives beyond 30 minutes while there is input', async () => {
    for (let i = 0; i < 8; i++) await typeAfter(5 * MINUTE)
    expect(exits()).toEqual([])
    expect(typed()).toBe('x'.repeat(8))
  })

  it('ends after 15 minutes without input', async () => {
    await typeAfter(0)
    await vi.advanceTimersByTimeAsync(14 * MINUTE)
    expect(exits()).toEqual([])
    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    expect(exits()).toEqual([{ type: 'terminal_exit', machineId: 'm1', sessionId, reason: 'idle' }])
    expect(toAgent('terminal_close')).toHaveLength(1)
  })

  it('ends after 8 hours even with input', async () => {
    for (let i = 0; i < 47; i++) await typeAfter(10 * MINUTE)
    expect(exits()).toEqual([])
    await vi.advanceTimersByTimeAsync(11 * MINUTE)
    expect(exits()).toEqual([{ type: 'terminal_exit', machineId: 'm1', sessionId, reason: 'max_age' }])
    expect(toAgent('terminal_close')).toHaveLength(1)
  })

  it('delivers 5000 fast keystrokes completely and in order', async () => {
    const text = Array.from({ length: 5000 }, (_, i) => String.fromCharCode(97 + (i % 26))).join('')
    for (const char of text) input(char)
    await flush()
    await vi.advanceTimersByTimeAsync(3000)
    expect(typed()).toBe(text)
    expect(toAgent('terminal_stdin').length).toBeLessThan(5000)
    expect(messages(browser).filter((m) => m.type === 'error')).toEqual([])
  })

  it('answers overflow if more than 1 MiB is waiting', async () => {
    // Use up the rate limit so that further input has to wait
    for (let i = 0; i < 200; i++) input('a')
    input('b'.repeat(600_000))
    input('c'.repeat(600_000))
    await flush()
    expect(messages(browser).filter((m) => m.type === 'error')).toEqual([
      expect.objectContaining({ code: 'overflow', sessionId }),
    ])
  })

  it('needs no database for input', async () => {
    const before = [mocks.findMachine, mocks.findUser, mocks.canAccessMachine].map((m) => m.mock.calls.length)
    expect(mocks.findMachine).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 20; i++) input('x')
    await flush()
    expect(typed()).toBe('x'.repeat(20))
    expect([mocks.findMachine, mocks.findUser, mocks.canAccessMachine].map((m) => m.mock.calls.length)).toEqual(before)
  })

  it('closes the shell when the browser leaves', async () => {
    browser.readyState = 3
    browser.emit('close')
    await flush()
    expect(toAgent('terminal_close')).toHaveLength(1)
    expect(toAgent('terminal_close')[0].data.sessionId).toBe(sessionId)
    expect(registry.getTerminalSession(sessionId)).toBeUndefined()
  })
})
