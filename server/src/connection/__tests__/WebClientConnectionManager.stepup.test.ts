import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'events'

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  canAccessMachine: vi.fn(),
  getAccessibleMachineIds: vi.fn(),
  auditCreate: vi.fn(),
}))

vi.mock('../../lib/prisma', () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}))
vi.mock('../../lib/authorization', () => ({
  canAccessMachine: mocks.canAccessMachine,
  getAccessibleMachineIds: mocks.getAccessibleMachineIds,
}))

import { WebClientConnectionManager } from '../WebClientConnectionManager'
import { ConnectionRegistry } from '../ConnectionRegistry'
import { grantStepUp, revokeSession, STEP_UP_TTL_MS } from '../../lib/session-state'

const SECRET = 'unit-test-jwt-secret-unit-test-jwt-secret'

function fakeSocket(): any {
  const s: any = new EventEmitter()
  s.readyState = 1
  s.send = vi.fn()
  s.close = vi.fn()
  return s
}

function clientMessages(ws: any): any[] {
  return ws.send.mock.calls.map((c: any[]) => JSON.parse(c[0]))
}

let sidCounter = 0

describe('WebClientConnectionManager step-up', () => {
  let manager: WebClientConnectionManager
  let registry: ConnectionRegistry
  let agentWs: any
  let sid: string
  const logger: any = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

  beforeEach(() => {
    vi.clearAllMocks()
    sid = `stepup-sid-${++sidCounter}`
    mocks.findUnique.mockResolvedValue({ role: 'user', active: true, username: 'alice' })
    mocks.canAccessMachine.mockResolvedValue(true)
    mocks.getAccessibleMachineIds.mockResolvedValue(['m1'])
    mocks.auditCreate.mockResolvedValue({})
    registry = new ConnectionRegistry()
    agentWs = fakeSocket()
    registry.setMachine('m1', agentWs)
    const prismaMock: any = {
      user: { findUnique: mocks.findUnique },
      auditLog: { create: mocks.auditCreate },
    }
    manager = new WebClientConnectionManager(
      prismaMock, registry, vi.fn(), async () => SECRET, logger, {} as any
    )
  })

  afterEach(() => {
    manager.dispose()
    vi.useRealTimers()
  })

  async function connect(): Promise<any> {
    const ws = fakeSocket()
    await manager.handleConnection(ws, { userId: 'u1', sid, exp: Math.floor(Date.now() / 1000) + 1800 })
    return ws
  }

  function send(ws: any, msg: any) {
    ws.emit('message', Buffer.from(JSON.stringify(msg)))
  }

  async function expectReplies(ws: any, count: number) {
    await vi.waitFor(() => expect(clientMessages(ws)).toHaveLength(count))
  }

  const spawn = { type: 'spawn_terminal', machineId: 'm1' }
  const exec = (command: string) => ({ type: 'execute_command', machineId: 'm1', commandId: 'c1', command })

  it('rejects spawn_terminal without a grant and audits it', async () => {
    const ws = await connect()
    send(ws, spawn)
    await expectReplies(ws, 1)
    expect(clientMessages(ws)[0]).toEqual({
      type: 'error',
      message: 'Forbidden',
      code: 'step_up_required',
      requestType: 'spawn_terminal',
      machineId: 'm1',
    })
    expect(agentWs.send).not.toHaveBeenCalled()
    expect(mocks.auditCreate.mock.calls[0][0].data).toMatchObject({
      action: 'STEP_UP_REQUIRED', userId: 'u1', machineId: 'm1', severity: 'warn',
    })
  })

  it('rejects a critical command without a grant and returns its commandId', async () => {
    const ws = await connect()
    send(ws, exec('reboot'))
    await expectReplies(ws, 1)
    expect(clientMessages(ws)[0]).toMatchObject({
      message: 'Forbidden', code: 'step_up_required', requestType: 'execute_command', commandId: 'c1',
    })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it('runs a harmless command without a grant', async () => {
    const handler = vi.spyOn(manager as any, 'handleExecuteCommand').mockResolvedValue(undefined)
    const ws = await connect()
    send(ws, exec('uptime'))
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1))
    expect(ws.send).not.toHaveBeenCalled()
  })

  it('allows spawn_terminal and critical commands with a grant', async () => {
    const spawnHandler = vi.spyOn(manager as any, 'handleSpawnTerminal').mockResolvedValue(undefined)
    const execHandler = vi.spyOn(manager as any, 'handleExecuteCommand').mockResolvedValue(undefined)
    grantStepUp('u1', sid)
    const ws = await connect()
    send(ws, spawn)
    send(ws, exec('reboot'))
    await vi.waitFor(() => {
      expect(spawnHandler).toHaveBeenCalledTimes(1)
      expect(execHandler).toHaveBeenCalledTimes(1)
    })
    expect(ws.send).not.toHaveBeenCalled()
  })

  it('ignores grants of another session or another user', async () => {
    const handler = vi.spyOn(manager as any, 'handleSpawnTerminal').mockResolvedValue(undefined)
    grantStepUp('u1', `${sid}-other`)
    grantStepUp('u2', sid)
    const ws = await connect()
    send(ws, spawn)
    await expectReplies(ws, 1)
    expect(clientMessages(ws)[0].code).toBe('step_up_required')
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects again once the grant has expired', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const handler = vi.spyOn(manager as any, 'handleSpawnTerminal').mockResolvedValue(undefined)
    grantStepUp('u1', sid)
    const ws = await connect()
    send(ws, spawn)
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1))

    vi.setSystemTime(Date.now() + STEP_UP_TTL_MS + 1)
    send(ws, spawn)
    await expectReplies(ws, 1)
    expect(clientMessages(ws)[0].code).toBe('step_up_required')
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('rejects every message after the session was revoked', async () => {
    grantStepUp('u1', sid)
    const ws = await connect()
    registry.setTerminalSession('s1', 'm1', ws)
    revokeSession(sid)

    send(ws, spawn)
    send(ws, exec('uptime'))
    send(ws, { type: 'trigger_scan', machineId: 'm1' })
    send(ws, { type: 'terminal_input', machineId: 'm1', sessionId: 's1', data: 'x' })
    send(ws, { type: 'terminal_resize', machineId: 'm1', sessionId: 's1', cols: 80, rows: 24 })

    await expectReplies(ws, 5)
    expect(clientMessages(ws).every((m) => m.message === 'Forbidden')).toBe(true)
    expect(agentWs.send).not.toHaveBeenCalled()
  })
})
