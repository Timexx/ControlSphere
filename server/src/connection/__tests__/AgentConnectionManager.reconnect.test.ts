import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'events'
import crypto from 'crypto'

vi.mock('../../lib/orchestrator', () => ({
  orchestrator: {
    handleOutput: vi.fn(),
    handleFinished: vi.fn().mockResolvedValue(undefined),
  },
}))
vi.mock('../../lib/realtime-events', async () => {
  const { EventEmitter } = await import('events')
  return { realtimeEvents: new EventEmitter() }
})
vi.mock('../../lib/state-cache', () => ({
  stateCache: {
    setOffline: vi.fn(),
    upsertMachine: vi.fn(),
    getMachine: vi.fn(),
    updateMachineStatus: vi.fn(),
    updateMetric: vi.fn(),
    updatePorts: vi.fn(),
  },
}))

import { AgentConnectionManager } from '../AgentConnectionManager'
import { ConnectionRegistry } from '../ConnectionRegistry'
import { RECONNECT_GRACE_MS } from '../CommandTracker'
import { SecureRemoteTerminalService } from '../../domain/services/SecureRemoteTerminalService'
import { realtimeEvents } from '../../lib/realtime-events'
import { stateCache } from '../../lib/state-cache'

const SECRET = 'a'.repeat(64)

function fakeSocket(): any {
  const s: any = new EventEmitter()
  s.readyState = 1
  s.send = vi.fn()
  s.close = vi.fn()
  return s
}

const req: any = { socket: { remoteAddress: '10.0.0.5' } }
const messages = (ws: any): any[] => ws.send.mock.calls.map((c: any[]) => JSON.parse(c[0]))
/** setImmediate stays real: lets the handlers finish without moving the clock. */
const flush = () => new Promise((r) => setImmediate(r))

describe('AgentConnectionManager reconnect', () => {
  let registry: ConnectionRegistry
  let terminalService: SecureRemoteTerminalService
  let broadcast: ReturnType<typeof vi.fn>
  let manager: AgentConnectionManager
  let browser: any
  const logger: any = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    vi.clearAllMocks()
    vi.stubEnv('SESSION_TOKEN_SECRET', 's'.repeat(64))
    vi.mocked(stateCache.getMachine).mockReturnValue({ status: 'online' } as any)
    const record = {
      id: 'm1', hostname: 'host1', ip: '10.0.0.5', osInfo: '{}', status: 'online',
      lastSeen: new Date(), createdAt: new Date(), updatedAt: new Date(),
      secretKeyHash: crypto.createHash('sha256').update(SECRET).digest('hex'),
    }
    const prisma: any = {
      machine: {
        findFirst: vi.fn().mockResolvedValue(record),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue(record),
        create: vi.fn().mockResolvedValue(record),
      },
      metric: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    }
    registry = new ConnectionRegistry()
    broadcast = vi.fn()
    terminalService = new SecureRemoteTerminalService(prisma, logger)
    manager = new AgentConnectionManager(prisma, registry, broadcast, logger, terminalService, 'test-jwt-secret')
    browser = fakeSocket()
  })

  afterEach(() => {
    ;(realtimeEvents as unknown as EventEmitter).removeAllListeners()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  function connect(): any {
    const ws = fakeSocket()
    manager.handleConnection(ws, req)
    return ws
  }

  async function send(ws: any, msg: any) {
    ws.emit('message', Buffer.from(JSON.stringify(msg)))
    await flush()
  }

  async function register(extra: Record<string, unknown> = {}): Promise<any> {
    const ws = connect()
    await send(ws, { type: 'register', secretKey: SECRET, hostname: 'host1', ip: '10.0.0.5', ...extra })
    return ws
  }

  async function drop(ws: any) {
    ws.readyState = 3
    ws.emit('close')
    await flush()
  }

  /** A shell as the web manager would open it ('system' needs no access check). */
  async function openShell(): Promise<string> {
    const { sessionId } = await terminalService.issueSessionToken('system', 'm1')
    terminalService.attachAgent(sessionId, {
      secret: SECRET,
      isConnected: () => registry.isConnected('m1'),
      send: (type, data) => {
        if (!registry.isConnected('m1')) return false
        registry.getMachine('m1')!.send(JSON.stringify({ type, data }))
        return true
      },
    })
    registry.setTerminalSession(sessionId, 'm1', browser)
    return sessionId
  }

  const ofType = (type: string) => messages(browser).filter((m) => m.type === type)
  const completed = () => broadcast.mock.calls.map((c) => c[0]).filter((e) => e.type === 'command_completed')

  describe('terminals', () => {
    it('keeps a shell over a short interruption', async () => {
      const first = await register()
      const sessionId = await openShell()
      await drop(first)
      expect(ofType('terminal_status')).toEqual([
        { type: 'terminal_status', machineId: 'm1', sessionId, status: 'agent_offline' },
      ])

      const second = await register({ terminals: [sessionId] })
      expect(ofType('terminal_status')[1]).toMatchObject({ sessionId, status: 'connected' })
      await vi.advanceTimersByTimeAsync(2 * RECONNECT_GRACE_MS)
      expect(ofType('terminal_exit')).toEqual([])
      expect(terminalService.sendInput(sessionId, 'ls')).toBe('ok')
      expect(messages(second).some((m) => m.type === 'terminal_stdin')).toBe(true)
    })

    it('ends the shell if the returning agent does not have it', async () => {
      const first = await register()
      const sessionId = await openShell()
      await drop(first)
      await register({ terminals: [] })
      expect(ofType('terminal_exit')).toEqual([
        { type: 'terminal_exit', machineId: 'm1', sessionId, reason: 'agent_restarted' },
      ])
    })

    it('ends the shell if the agent stays away', async () => {
      const ws = await register()
      const sessionId = await openShell()
      await drop(ws)
      await vi.advanceTimersByTimeAsync(RECONNECT_GRACE_MS - 1)
      expect(ofType('terminal_exit')).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect(ofType('terminal_exit')).toEqual([
        { type: 'terminal_exit', machineId: 'm1', sessionId, reason: 'agent_offline' },
      ])
    })

    it('tells the agent to close a shell the server does not know', async () => {
      const ws = await register({ terminals: ['ghost'] })
      const close = messages(ws).filter((m) => m.type === 'terminal_close')
      expect(close).toHaveLength(1)
      expect(close[0].data).toMatchObject({ sessionId: 'ghost', machineId: 'm1' })
    })

    it('passes terminal_exit of the agent on', async () => {
      const ws = await register()
      const sessionId = await openShell()
      await send(ws, { type: 'terminal_exit', sessionId, exitCode: 2 })
      expect(ofType('terminal_exit')).toEqual([
        { type: 'terminal_exit', machineId: 'm1', sessionId, reason: 'exited', exitCode: 2 },
      ])
      expect(messages(ws).some((m) => m.type === 'terminal_close')).toBe(false)
    })

    it('ignores terminal_exit for a shell of another machine', async () => {
      const ws = await register()
      registry.setTerminalSession('other', 'm2', browser)
      await send(ws, { type: 'terminal_exit', sessionId: 'other', machineId: 'm2', exitCode: 0 })
      expect(browser.send).not.toHaveBeenCalled()
      expect(registry.getTerminalSession('other')).toBe('m2')
    })

    it('skips output for a slow browser and says so once', async () => {
      const ws = await register()
      const sessionId = await openShell()
      const output = (text: string) => send(ws, { type: 'terminal_output', sessionId, output: text })

      browser.bufferedAmount = 4 * 1024 * 1024 + 1
      await output('lost-1')
      await output('lost-2')
      expect(ofType('terminal_output')).toEqual([])

      browser.bufferedAmount = 0
      await output('next')
      await output('after')
      const [first, second] = ofType('terminal_output')
      expect(first.output).toContain('Ausgabe übersprungen')
      expect(first.output.endsWith('next')).toBe(true)
      expect(first.output).not.toContain('lost')
      expect(second.output).toBe('after')
    })
  })

  describe('commands', () => {
    const track = (over: Record<string, unknown> = {}) =>
      registry.commands.track({ commandId: 'c1', machineId: 'm1', kind: 'web', ...over })

    it('keeps a command running over a short interruption', async () => {
      const first = await register()
      track()
      await drop(first)
      await vi.advanceTimersByTimeAsync(RECONNECT_GRACE_MS / 2)
      const second = await register({ runningCommands: ['c1'] })
      await vi.advanceTimersByTimeAsync(2 * RECONNECT_GRACE_MS)
      expect(completed()).toEqual([])

      await send(second, { type: 'command_response', commandId: 'c1', output: 'done', exitCode: 0, completed: true })
      expect(completed()).toEqual([expect.objectContaining({ commandId: 'c1', exitCode: 0 })])
    })

    it('reports agent_restarted for a command the agent no longer has', async () => {
      const first = await register()
      track()
      await drop(first)
      await register({ runningCommands: [] })
      expect(completed()).toEqual([
        expect.objectContaining({ commandId: 'c1', machineId: 'm1', exitCode: -1, reason: 'agent_restarted' }),
      ])
    })

    it('counts a restart as success for a reboot command', async () => {
      const first = await register()
      track({ power: true })
      await drop(first)
      await register({ runningCommands: [] })
      expect(completed()).toEqual([expect.objectContaining({ commandId: 'c1', exitCode: 0 })])
      expect(completed()[0]).not.toHaveProperty('reason')
    })
  })

  it('announces a machine as online again on a heartbeat after it was marked offline', async () => {
    const ws = await register()
    broadcast.mockClear()
    vi.mocked(stateCache.getMachine).mockReturnValue({ status: 'offline' } as any)
    await send(ws, { type: 'heartbeat', machineId: 'm1', metrics: {} })
    expect(broadcast).toHaveBeenCalledWith({ type: 'machine_status_changed', machineId: 'm1', status: 'online' })
  })

  it.each([
    ['a key that is too short', 'abc'],
    ['a key that is not hex', 'z'.repeat(64)],
  ])('answers a registration with %s with an error and closes', async (_name, secretKey) => {
    const ws = await register({ secretKey })
    expect(messages(ws)[0]).toMatchObject({ type: 'error' })
    expect(ws.close).toHaveBeenCalledWith(1008, expect.any(String))
    expect(registry.getMachine('m1')).toBeNull()
  })
})
