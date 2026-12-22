import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'events'
import crypto from 'crypto'

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  canAccessMachine: vi.fn(),
  getAccessibleMachineIds: vi.fn(),
  auditCreate: vi.fn(),
  findMachine: vi.fn(),
  findPackages: vi.fn(),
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
const MACHINE_KEY = 'c'.repeat(64)

function fakeSocket(): any {
  const s: any = new EventEmitter()
  s.readyState = 1
  s.send = vi.fn()
  s.close = vi.fn()
  return s
}

const messages = (ws: any): any[] => ws.send.mock.calls.map((c: any[]) => JSON.parse(c[0]))

let sidCounter = 0

describe('WebClientConnectionManager commands', () => {
  let manager: WebClientConnectionManager
  let registry: ConnectionRegistry
  let agentWs: any
  let sid: string
  const logger: any = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('SESSION_TOKEN_SECRET', 's'.repeat(64))
    sid = `commands-sid-${++sidCounter}`
    mocks.findUser.mockResolvedValue({ role: 'user', active: true, username: 'alice' })
    mocks.canAccessMachine.mockResolvedValue(true)
    mocks.getAccessibleMachineIds.mockResolvedValue(['m1'])
    mocks.auditCreate.mockResolvedValue({})
    mocks.findMachine.mockResolvedValue({ secretKey: new SecretEncryptionService(JWT_SECRET).encrypt(MACHINE_KEY) })
    mocks.findPackages.mockResolvedValue([])
    const prisma: any = {
      user: { findUnique: mocks.findUser },
      auditLog: { create: mocks.auditCreate },
      machine: { findUnique: mocks.findMachine },
      vMPackage: { findMany: mocks.findPackages },
    }
    registry = new ConnectionRegistry()
    agentWs = fakeSocket()
    registry.setMachine('m1', agentWs, ['cancel_command'])
    manager = new WebClientConnectionManager(
      prisma, registry, vi.fn(), async () => JWT_SECRET, logger, new SecureRemoteTerminalService(prisma, logger)
    )
  })

  afterEach(() => {
    manager.dispose()
    for (const id of ['c1', 'c9']) registry.commands.finish(id)
    vi.unstubAllEnvs()
  })

  async function connect(): Promise<any> {
    const ws = fakeSocket()
    await manager.handleConnection(ws, { userId: 'u1', sid, exp: Math.floor(Date.now() / 1000) + 1800 })
    return ws
  }

  const send = (ws: any, msg: any) => ws.emit('message', Buffer.from(JSON.stringify(msg)))
  const exec = (over: Record<string, unknown> = {}) =>
    ({ type: 'execute_command', machineId: 'm1', commandId: 'c1', command: 'uptime', ...over })
  const cancel = (commandId = 'c1') => ({ type: 'cancel_command', machineId: 'm1', commandId })

  async function reply(ws: any): Promise<any> {
    await vi.waitFor(() => expect(ws.send).toHaveBeenCalled())
    return messages(ws)[0]
  }

  async function toAgent(count: number): Promise<any[]> {
    await vi.waitFor(() => expect(agentWs.send).toHaveBeenCalledTimes(count))
    return messages(agentWs)
  }

  function expectSigned(message: any) {
    const { sessionId, machineId, payload, nonce, timestamp, hmac } = message.data
    const expected = crypto
      .createHmac('sha256', MACHINE_KEY)
      .update(JSON.stringify({ type: message.type, sessionId, machineId, payload, nonce, timestamp }))
      .digest('hex')
    expect(hmac).toBe(expected)
    expect(machineId).toBe('m1')
  }

  it('sends execute_command signed, with its time limit and without a session token', async () => {
    const ws = await connect()
    send(ws, exec({ timeoutSeconds: 30 }))
    const [message] = await toAgent(1)

    expect(message.type).toBe('execute_command')
    expectSigned(message)
    expect(JSON.parse(message.data.payload)).toEqual({ commandId: 'c1', command: 'uptime', timeoutSeconds: 30 })
    expect(agentWs.send.mock.calls[0][0]).not.toContain('sessionToken')
    expect(agentWs.send.mock.calls[0][0]).not.toContain(MACHINE_KEY)
    expect(ws.send).not.toHaveBeenCalled()
  })

  it('sends trigger_scan signed and says why it could not be sent', async () => {
    const ws = await connect()
    send(ws, { type: 'trigger_scan', machineId: 'm1' })
    const [message] = await toAgent(1)
    expect(message.type).toBe('trigger_scan')
    expectSigned(message)
    agentWs.readyState = 3
    send(ws, { type: 'trigger_scan', machineId: 'm1' })
    expect(await reply(ws)).toMatchObject({ type: 'error', code: 'agent_offline', requestType: 'trigger_scan' })
  })

  it('audits a command as COMMAND_EXEC, not as a shell', async () => {
    const ws = await connect()
    send(ws, exec())
    await vi.waitFor(() => expect(mocks.auditCreate).toHaveBeenCalled())
    expect(mocks.auditCreate.mock.calls.map((c) => c[0].data.action)).toEqual(['COMMAND_EXEC'])
    expect(mocks.auditCreate.mock.calls[0][0].data).toMatchObject({ userId: 'u1', machineId: 'm1' })
  })

  it('answers agent_offline with the commandId', async () => {
    agentWs.readyState = 3
    const ws = await connect()
    send(ws, exec())
    expect(await reply(ws)).toMatchObject({ type: 'error', code: 'agent_offline', commandId: 'c1' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it.each([0, 1.5, 21601, '10'])('rejects timeoutSeconds %j', async (timeoutSeconds) => {
    const ws = await connect()
    send(ws, exec({ timeoutSeconds }))
    expect(await reply(ws)).toMatchObject({ type: 'error', code: 'invalid_message', commandId: 'c1' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it('rejects a commandId that is still open', async () => {
    const ws = await connect()
    send(ws, exec())
    send(ws, exec())
    expect(await reply(ws)).toMatchObject({ code: 'duplicate_command', commandId: 'c1' })
    expect(agentWs.send).toHaveBeenCalledTimes(1)
  })

  it('lets the user cancel their own command', async () => {
    const ws = await connect()
    send(ws, exec())
    send(ws, cancel())
    const [, message] = await toAgent(2)
    expect(message.type).toBe('cancel_command')
    expectSigned(message)
    expect(JSON.parse(message.data.payload)).toEqual({ commandId: 'c1' })
    expect(ws.send).not.toHaveBeenCalled()
  })

  it('answers agent_too_old if the agent cannot cancel', async () => {
    registry.setMachine('m1', agentWs)
    registry.commands.track({ commandId: 'c1', machineId: 'm1', kind: 'web', userId: 'u1' })
    const ws = await connect()
    send(ws, cancel())
    expect(await reply(ws)).toMatchObject({ code: 'agent_too_old', commandId: 'c1' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it('forbids a user to cancel the command of somebody else', async () => {
    registry.commands.track({ commandId: 'c9', machineId: 'm1', kind: 'web', userId: 'u2' })
    const ws = await connect()
    send(ws, cancel('c9'))
    expect(await reply(ws)).toMatchObject({ code: 'forbidden', commandId: 'c9' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it('lets an admin cancel the command of somebody else', async () => {
    mocks.findUser.mockResolvedValue({ role: 'admin', active: true, username: 'root' })
    registry.commands.track({ commandId: 'c9', machineId: 'm1', kind: 'web', userId: 'u2' })
    const ws = await connect()
    send(ws, cancel('c9'))
    const [message] = await toAgent(1)
    expect(message.type).toBe('cancel_command')
    expect(ws.send).not.toHaveBeenCalled()
  })

  it('does not cancel job commands here', async () => {
    registry.commands.track({ commandId: 'c9', machineId: 'm1', kind: 'job' })
    const ws = await connect()
    send(ws, cancel('c9'))
    expect(await reply(ws)).toMatchObject({ code: 'not_found' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  const update = { type: 'update_packages', machineId: 'm1', commandId: 'c1', packages: ['p1', 'p2'] }

  it('rejects update_packages without step-up', async () => {
    const ws = await connect()
    send(ws, update)
    expect(await reply(ws)).toMatchObject({ code: 'step_up_required', commandId: 'c1' })
    expect(mocks.findPackages).not.toHaveBeenCalled()
    expect(agentWs.send).not.toHaveBeenCalled()
  })

  it('builds the update command from the names in the database', async () => {
    mocks.findPackages.mockResolvedValue([{ name: 'curl', manager: 'apt' }, { name: 'a;id', manager: 'apt' }])
    grantStepUp('u1', sid)
    const ws = await connect()
    send(ws, { ...update, command: 'echo from-browser' })
    const [message] = await toAgent(1)

    expectSigned(message)
    const { command } = JSON.parse(message.data.payload)
    expect(command).toContain('--only-upgrade curl')
    expect(command).not.toContain('a;id')
    expect(command).not.toContain('from-browser')
    expect(mocks.findPackages.mock.calls[0][0].where).toMatchObject({ machineId: 'm1', id: { in: ['p1', 'p2'] } })
  })

  it('answers no_packages if nothing matches', async () => {
    grantStepUp('u1', sid)
    const ws = await connect()
    send(ws, update)
    expect(await reply(ws)).toMatchObject({ code: 'no_packages', commandId: 'c1' })
    expect(agentWs.send).not.toHaveBeenCalled()
  })
})
