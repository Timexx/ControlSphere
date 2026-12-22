import { WebSocket } from 'ws'
import { PrismaClient } from '@prisma/client'
import { ConnectionRegistry } from './ConnectionRegistry'
import { ILogger } from '../types/logger'
import { MessageParser } from '../protocol/parser/MessageParser'
import { MessageValidator } from '../protocol/validator/MessageValidator'
import { MessageRouter } from '../protocol/router/MessageRouter'
import { SecureRemoteTerminalService } from '../domain/services/SecureRemoteTerminalService'
import { SecretEncryptionService } from '../infrastructure/crypto/SecretEncryptionService'
import type { MachineAccess } from './ConnectionRegistry'
import { AgentGateway, type DispatchError } from './AgentGateway'
import { TerminalLifecycle } from './TerminalLifecycle'
// Relative imports only: '@/...' aliases do not resolve in the ts-node custom server
// (which is also why lib/audit.ts cannot be used here).
import { canAccessMachine, getAccessibleMachineIds, type UserRole } from '../lib/authorization'
import { getAgentBinary } from '../lib/agent-manifest'
import { isCriticalCommand } from '../lib/critical-commands'
import { buildPackageUpdate, PACKAGE_UPDATE_TIMEOUT_SECONDS } from '../lib/package-update'
import { hasStepUp, isSessionLive, STEP_UP_REQUIRED } from '../lib/session-state'
import type { WebSessionContext } from '../types/auth'
import { randomBytes } from 'crypto'

/** Rollback of a broken update can take ~3.5 min (3 × 60 s watchdog + restarts). */
const AGENT_UPDATE_TIMEOUT_MS = 6 * 60_000

/** Agent OS for the manifest lookup (osInfo JSON as stored on register). */
export function agentOsFromOsInfo(osInfo: string | null | undefined): 'linux' | 'windows' {
  return /windows/i.test(osInfo || '') ? 'windows' : 'linux'
}

const VALID_ROLES: UserRole[] = ['admin', 'user', 'viewer']
const ACCESS_REFRESH_MS = 60_000

/** Message types a web client may send, and what each one requires. */
const MESSAGE_POLICY: Record<string, { roles: UserRole[]; machine: boolean }> = {
  spawn_terminal:  { roles: ['admin', 'user'], machine: true },
  terminal_input:  { roles: ['admin', 'user'], machine: true },
  terminal_resize: { roles: ['admin', 'user'], machine: true },
  terminal_close:  { roles: ['admin', 'user', 'viewer'], machine: true },
  execute_command: { roles: ['admin', 'user'], machine: true },
  cancel_command:  { roles: ['admin', 'user'], machine: true },
  update_packages: { roles: ['admin', 'user'], machine: true },
  trigger_scan:    { roles: ['admin', 'user'], machine: true },
  update_agent:    { roles: ['admin'],         machine: true },
}

/** Messages about an open terminal, checked without the database. */
const TERMINAL_MESSAGES = new Set(['terminal_input', 'terminal_resize', 'terminal_close'])

/** A request that cannot be carried out; the code is translated in the browser. */
class RequestError extends Error {
  readonly expected = true
  constructor(readonly code: DispatchError | 'not_found' | 'overflow' | 'forbidden' | 'no_packages' | 'unsupported_packages') {
    super(code)
  }
}

interface AuthenticatedClient {
  userId: string
  username?: string
  role: UserRole
  sid: string
  sessionExp: number
}

/**
 * WebClientConnectionManager - Manages WebSocket connections from web clients
 * 
 * ISO 27001 Compliance:
 * - A.14.2.1: Input Validation - All client messages validated via Protocol Layer
 * - A.14.1.2: User Identification - session cookie and origin validated on upgrade
 * - A.13.1.3: Network segmentation - Web clients isolated from agent communication
 * 
 * Architecture:
 * Upgrade (cookie + origin) → Parser → Validator → Router → Agent Dispatch
 */
export class WebClientConnectionManager {
  private parser: MessageParser
  private validator: MessageValidator
  private router: MessageRouter
  private gateway: AgentGateway
  private terminals: TerminalLifecycle
  private accessRefreshTimer: NodeJS.Timeout | null = null

  constructor(
    private readonly prisma: PrismaClient,
    private readonly registry: ConnectionRegistry,
    private readonly broadcast: (data: any) => void,
    jwtSecret: () => Promise<string>,
    private readonly logger: ILogger,
    private readonly terminalService: SecureRemoteTerminalService
  ) {
    // Initialize Protocol Layer components
    this.parser = new MessageParser(logger)
    this.validator = new MessageValidator(logger)
    this.router = new MessageRouter(logger)
    
    let encryption: Promise<SecretEncryptionService> | undefined
    this.gateway = new AgentGateway(prisma, registry, terminalService, () =>
      (encryption ??= jwtSecret().then((secret) => new SecretEncryptionService(secret))), logger)
    this.terminals = new TerminalLifecycle(registry, terminalService, logger)
    terminalService.onSessionExpired = (sessionId, reason) => this.terminals.end(sessionId, reason)

    // Register handlers for all web client message types
    this.registerHandlers()

    // Keep role + machine access of connected clients fresh (role changes,
    // revoked access, deactivated users take effect within a minute).
    this.accessRefreshTimer = setInterval(() => {
      this.refreshAllClients().catch((error) =>
        this.logger.warn('WebClientAccessRefreshFailed', { error: (error as Error).message })
      )
    }, ACCESS_REFRESH_MS)
    this.accessRefreshTimer.unref?.()
  }

  /** Stop background timers (tests / shutdown). */
  dispose(): void {
    if (this.accessRefreshTimer) clearInterval(this.accessRefreshTimer)
    this.accessRefreshTimer = null
  }

  private async auditDenied(action: string, userId: string, machineId: string | undefined, details: Record<string, unknown>): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          userId,
          machineId: machineId ?? null,
          severity: 'warn',
          details: JSON.stringify(details),
        },
      })
    } catch {
      // auditing must never break request handling (e.g. unknown machineId FK)
    }
  }

  /** Load role/active flag from the DB. Returns null for unknown or inactive users. */
  private async loadClientUser(userId: string): Promise<{ role: UserRole; username: string } | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, active: true, username: true },
    })
    if (!user || !user.active) return null
    const role = VALID_ROLES.includes(user.role as UserRole) ? (user.role as UserRole) : 'viewer'
    return { role, username: user.username }
  }

  private async loadMachineAccess(userId: string, role: UserRole): Promise<MachineAccess> {
    const ids = await getAccessibleMachineIds(userId, role)
    return ids === 'all' ? 'all' : new Set(ids)
  }

  private async refreshAllClients(): Promise<void> {
    for (const [ws, info] of Array.from(this.registry.listWebClientEntries())) {
      // Sockets outlive the cookie they were opened with: close them on logout
      // and once the session has expired without being refreshed.
      const live = !info.sid || isSessionLive(info.sid, info.sessionExp ?? 0)
      const user = live ? await this.loadClientUser(info.userId) : null
      if (!user) {
        this.logger.warn('WebClientRevoked', { userId: info.userId })
        this.endTerminals(ws, 'access_revoked')
        try { ws.close(1008, 'Unauthorized') } catch {}
        this.registry.deleteWebClient(ws)
        continue
      }
      const machineAccess = await this.loadMachineAccess(info.userId, user.role)
      this.registry.updateWebClient(ws, { role: user.role, machineAccess, accessLoadedAt: Date.now() })
      for (const sessionId of this.registry.terminalSessionsOwnedBy(ws)) {
        const machineId = this.registry.getTerminalSession(sessionId)!
        if (user.role === 'viewer' || !this.registry.canClientSeeMachine(ws, machineId)) {
          this.terminals.end(sessionId, 'access_revoked')
        }
      }
    }
  }

  /**
   * Authorize a web client message before it is routed.
   * Role comes from the (periodically refreshed) DB state, not the JWT.
   * Privileged one-shot actions re-check machine access against the DB;
   * high-frequency terminal input relies on the cached access + session ownership.
   */
  private async authorizeMessage(ws: WebSocket, client: AuthenticatedClient, type: string, data: any): Promise<string | null> {
    const policy = MESSAGE_POLICY[type]
    if (!policy) return 'unsupported message type'

    const info = this.registry.getWebClient(ws)
    const role = info?.role ?? client.role
    if (!policy.roles.includes(role)) return `role ${role} not allowed`
    if (!isSessionLive(client.sid, client.sessionExp)) return 'session ended'

    if (policy.machine) {
      const machineId = typeof data?.machineId === 'string' ? data.machineId : ''
      if (!machineId) return 'machineId missing'

      if (TERMINAL_MESSAGES.has(type)) {
        if (!this.registry.canClientSeeMachine(ws, machineId)) return 'no machine access'
        const sessionId = data?.sessionId
        if (this.registry.getTerminalSession(sessionId) !== machineId) return 'session does not belong to machine'
        if (this.registry.getTerminalOwner(sessionId) !== ws) return 'session not owned by this connection'
      } else {
        if (!(await canAccessMachine(client.userId, role, machineId))) return 'no machine access'
      }
    }

    // Confirmed on the server, so the dialog in the browser cannot be skipped
    const needsStepUp =
      type === 'spawn_terminal' || type === 'update_packages' || (type === 'execute_command' && isCriticalCommand(String(data?.command ?? '')))
    if (needsStepUp && !hasStepUp(client.userId, client.sid)) return STEP_UP_REQUIRED
    return null
  }

  /**
   * Register all handlers for web client message types
   * ISO 27001 A.14.2.1: Input validation before handler execution
   */
  private registerHandlers(): void {
    this.router.register('spawn_terminal', (data: any) => this.handleSpawnTerminal(data))
    this.router.register('terminal_input', (data: any) => this.handleTerminalInput(data))
    this.router.register('terminal_resize', (data: any) => this.handleTerminalResize(data))
    this.router.register('terminal_close', (data: any) => this.terminals.end(data.sessionId, 'closed'))
    this.router.register('execute_command', (data: any) => this.handleExecuteCommand(data))
    this.router.register('cancel_command', (data: any) => this.handleCancelCommand(data))
    this.router.register('update_packages', (data: any) => this.handleUpdatePackages(data))
    this.router.register('update_agent', (data: any) => this.handleUpdateAgent(data))
    this.router.register('trigger_scan', (data: any) => this.handleTriggerScan(data))
  }

  /** Every refused request is answered, with the ids needed to match it. */
  private sendError(ws: WebSocket, request: any, code: string, message: string): void {
    if (ws.readyState !== WebSocket.OPEN) return
    const ids: Record<string, string> = {}
    for (const key of ['requestId', 'commandId', 'sessionId', 'machineId']) {
      if (typeof request?.[key] === 'string') ids[key] = request[key].slice(0, 64)
    }
    ws.send(JSON.stringify({ type: 'error', message, code, requestType: request?.type, ...ids }))
  }

  /**
   * Handle WebSocket connection from web client
   * Protocol Layer Integration: Session → Parser → Validator → Router
   */
  async handleConnection(ws: WebSocket, context: WebSessionContext | undefined): Promise<void> {
    // Step 1: The upgrade handler has verified cookie and origin
    if (!context) {
      this.logger.warn('WebClientAuthenticationFailed')
      ws.close(1008, 'Unauthorized')
      return
    }
    // Messages sent right after opening must wait until the listener exists
    const pausable = ws as unknown as { pause?: () => void; resume?: () => void }
    pausable.pause?.()

    // Step 1b: Resolve role + machine access from the DB (user must exist and be active)
    let session: AuthenticatedClient
    try {
      const user = await this.loadClientUser(context.userId)
      if (!user) {
        this.logger.warn('WebClientUserInactiveOrUnknown', { userId: context.userId })
        pausable.resume?.() // the close handshake needs a reading socket
        ws.close(1008, 'Unauthorized')
        return
      }
      session = {
        userId: context.userId,
        username: user.username,
        role: user.role,
        sid: context.sid,
        sessionExp: context.exp,
      }
      const machineAccess = await this.loadMachineAccess(session.userId, session.role)
      this.registry.setWebClient(ws, {
        userId: session.userId,
        username: session.username,
        role: session.role,
        machineAccess,
        accessLoadedAt: Date.now(),
        sid: session.sid,
        sessionExp: session.sessionExp,
      })
    } catch (error) {
      this.logger.error('WebClientAuthorizationLoadFailed', { error: (error as Error).message })
      pausable.resume?.()
      ws.close(1011, 'Internal error')
      return
    }
    this.logger.info('WebClientAuthenticated', { userId: session.userId, username: session.username, role: session.role })

    // One message after the other, otherwise keystrokes overtake each other
    let queue = Promise.resolve()
    ws.on('message', (data) => {
      queue = queue.then(() => this.processMessage(ws, session, data as Buffer)).catch((error) => {
        this.logger.error('WebClientMessageError', { error: (error as Error).message })
      })
    })

    const leave = () => {
      this.endTerminals(ws, 'closed')
      this.registry.deleteWebClient(ws)
    }
    ws.on('close', () => {
      this.logger.info('WebClientDisconnected', { userId: session.userId })
      leave()
    })
    ws.on('error', (error) => {
      this.logger.error('WebClientSocketError', { error: (error as Error).message })
      leave()
    })

    pausable.resume?.()
  }

  private async processMessage(ws: WebSocket, session: AuthenticatedClient, raw: Buffer): Promise<void> {
    const message = this.parser.parse(raw)
    const type = message?.data?.type
    if (typeof type !== 'string') {
      this.logger.warn('WebClientMessageMissingType', { fields: Object.keys(message?.data ?? {}).slice(0, 20) })
      this.sendError(ws, null, 'invalid_message', 'Invalid message format')
      return
    }

    const validation = this.validator.validate(message!.data, type)
    if (!validation.valid) {
      this.logger.warn('WebClientMessageValidationFailed', { type, errors: validation.errors })
      this.sendError(ws, message!.data, 'invalid_message', 'Invalid message format')
      return
    }
    const request = validation.data

    // Role and machine access, before anything reaches an agent
    const denied = await this.authorizeMessage(ws, session, type, request)
    if (denied) {
      this.logger.warn('WebClientMessageForbidden', {
        type, userId: session.userId, machineId: request.machineId, reason: denied,
      })
      if (!TERMINAL_MESSAGES.has(type)) {
        await this.auditDenied(
          denied === STEP_UP_REQUIRED ? 'STEP_UP_REQUIRED' : 'MACHINE_ACCESS_DENIED',
          session.userId, request.machineId, { reason: denied, type, channel: 'websocket' }
        )
      }
      this.sendError(ws, request, denied === STEP_UP_REQUIRED ? STEP_UP_REQUIRED : 'forbidden', 'Forbidden')
      return
    }

    try {
      await this.router.route(type, { ...request, userId: session.userId, username: session.username, clientWs: ws })
    } catch (error) {
      if (error instanceof RequestError) {
        this.logger.info('WebClientRequestRefused', { type, machineId: request.machineId, reason: error.code })
        this.sendError(ws, request, error.code, 'Request could not be carried out')
        return
      }
      this.logger.error('WebClientMessageHandlingFailed', { type, error: (error as Error).message })
      this.sendError(ws, request, 'internal_error', 'Failed to process message')
    }
  }

  /**
   * Open a shell on the machine. The browser learns the session id from
   * `terminal_session_created` and its end from `terminal_exit`.
   */
  private async handleSpawnTerminal(data: any): Promise<void> {
    const { machineId, userId, requestId } = data
    const clientWs: WebSocket = data.clientWs

    if (!this.registry.isConnected(machineId)) throw new RequestError('agent_offline')
    const secret = await this.gateway.machineSecret(machineId)
    if (!secret) throw new RequestError('machine_key_missing')
    const token = await this.terminalService.issueSessionToken(userId, machineId, ['terminal_input', 'terminal_resize'])
    const { sessionId } = token

    // Look the socket up each time: the agent may reconnect during the session
    const send = (type: string, payload: unknown): boolean => {
      if (!this.registry.isConnected(machineId)) return false
      this.registry.getMachine(machineId)!.send(JSON.stringify({ type, data: payload }))
      return true
    }
    this.terminalService.attachAgent(sessionId, { secret, send, isConnected: () => this.registry.isConnected(machineId) })
    this.registry.setTerminalSession(sessionId, machineId, clientWs)

    if (clientWs.readyState !== WebSocket.OPEN || !send('spawn_shell', { sessionId })) {
      this.registry.deleteTerminalSession(sessionId)
      await this.terminalService.endSession(sessionId, 'not_started')
      throw new RequestError('agent_offline')
    }
    clientWs.send(JSON.stringify({
      type: 'terminal_session_created', sessionId, machineId, ...(requestId ? { requestId } : {}),
    }))
  }

  private handleTerminalInput(data: any): void {
    const result = this.terminalService.sendInput(data.sessionId, String(data.input ?? data.data ?? ''))
    if (result !== 'ok') throw new RequestError(result)
  }

  private handleTerminalResize(data: any): void {
    const { sessionId, cols, rows } = data
    // Not worth an error: the size is sent again after the next change
    this.terminalService.sendToAgent(sessionId, 'terminal_resize', { cols, rows })
  }

  private async handleExecuteCommand(data: any): Promise<void> {
    const { machineId, command, timeoutSeconds, userId } = data
    const commandId: string = data.commandId ?? `cmd-${randomBytes(8).toString('hex')}`
    const error = await this.gateway.sendCommand({ machineId, commandId, command, timeoutSeconds, userId, kind: 'web' })
    if (error) throw new RequestError(error)
    await this.auditCommand(userId, machineId, { commandId, command })
  }

  private async handleCancelCommand(data: any): Promise<void> {
    const { machineId, commandId, userId, clientWs } = data
    const command = this.registry.commands.get(commandId)
    // Jobs are stopped on the job page, which checks who may do that
    if (!command || command.machineId !== machineId || command.kind !== 'web') throw new RequestError('not_found')
    if (command.userId !== userId && this.registry.getWebClient(clientWs)?.role !== 'admin') throw new RequestError('forbidden')
    const error = await this.gateway.cancelCommand(machineId, commandId, userId)
    if (error) throw new RequestError(error)
  }

  /**
   * Install updates. The browser only names packages by id; names come from
   * the database, are checked and turned into a command here.
   */
  private async handleUpdatePackages(data: any): Promise<void> {
    const { machineId, commandId, userId } = data
    const packages = await this.prisma.vMPackage.findMany({
      where: {
        machineId,
        status: { in: ['update_available', 'security_update'] },
        ...(data.packages === 'all' ? {} : { id: { in: data.packages } }),
      },
      select: { name: true, manager: true },
    })
    if (!packages.length) throw new RequestError('no_packages')
    const command = buildPackageUpdate(packages, data.packages === 'all')
    if (!command) throw new RequestError('unsupported_packages')
    const error = await this.gateway.sendCommand({
      machineId, commandId, command, timeoutSeconds: PACKAGE_UPDATE_TIMEOUT_SECONDS, userId, kind: 'web',
    })
    if (error) throw new RequestError(error)
    await this.auditCommand(userId, machineId, { commandId, command })
  }

  /** Who ran what; the agent itself reports start and end without the user. */
  private async auditCommand(userId: string, machineId: string, details: { commandId: string; command: string }): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'COMMAND_EXEC', userId, machineId,
          details: JSON.stringify({ ...details, command: details.command.slice(0, 2000) }),
        },
      })
    } catch (error) {
      this.logger.error('AuditLogFailed', { error: (error as Error).message })
    }
  }

  /**
   * Handle update agent request (admin only, see MESSAGE_POLICY).
   *
   * The browser only names the machine. Target version, SHA-256 and size come
   * from the server's agent manifest, and the message is HMAC-signed with the
   * machine secret like execute_command. The agent derives the download URL
   * from its own configured server URL, so no URL is ever sent.
   */
  private async handleUpdateAgent(data: any): Promise<void> {
    const { machineId, userId, clientWs } = data
    const commandId: string =
      typeof data.commandId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(data.commandId)
        ? data.commandId
        : `upd-${randomBytes(8).toString('hex')}`
    const reject = (output: string, exitCode = 1) => {
      this.logger.warn('UpdateAgentRejected', { machineId, reason: output.trim() })
      this.sendCommandResult(clientWs, machineId, commandId, output, exitCode)
    }

    if (!machineId || !userId) {
      this.logger.warn('UpdateAgentMissingFields', { machineId })
      return
    }

    const agentWs = this.registry.getMachine(machineId)
    if (!agentWs || agentWs.readyState !== 1) {
      reject('Agent ist nicht verbunden.\n')
      return
    }

    const machine = await this.prisma.machine.findUnique({
      where: { id: machineId },
      select: { secretKey: true, agentVersion: true, agentArch: true, osInfo: true },
    })
    if (!machine || !machine.secretKey) {
      reject('Maschine oder Maschinen-Secret nicht gefunden.\n')
      return
    }
    if (!machine.agentVersion || !machine.agentArch) {
      reject('Dieser Agent meldet keine Version und kann sich nicht selbst aktualisieren – einmalige Neuinstallation über install-agent.sh nötig.\n')
      return
    }

    const os = agentOsFromOsInfo(machine.osInfo)
    const entry = await getAgentBinary(os, machine.agentArch)
    if (!entry) {
      reject(`Kein Agent-Build für ${os}/${machine.agentArch} im Manifest.\n`)
      return
    }
    const { manifest, binary } = entry
    if (manifest.version === machine.agentVersion) {
      reject(`Agent ist bereits aktuell (${manifest.version}).\n`, 0)
      return
    }
    // Check and reserve without an await in between (no double updates)
    if (this.registry.hasPendingAgentUpdate(machineId)) {
      reject('Für diese Maschine läuft bereits ein Update.\n')
      return
    }
    const timer = setTimeout(() => {
      // Still pending → neither success nor failure was reported by the agent
      if (this.registry.finishAgentUpdate(commandId)) {
        this.registry.commands.finish(commandId)
        this.logger.warn('UpdateAgentTimeout', { machineId, commandId, targetVersion: manifest.version })
        this.broadcast({
          type: 'command_output', machineId, commandId, completed: false,
          output: `Keine Rückmeldung des Agents innerhalb von ${AGENT_UPDATE_TIMEOUT_MS / 60_000} Minuten – Status der Maschine prüfen.\n`,
        })
        this.broadcast({ type: 'command_completed', machineId, commandId, exitCode: 1, timestamp: new Date() })
      }
    }, AGENT_UPDATE_TIMEOUT_MS)
    timer.unref?.()
    this.registry.startAgentUpdate(commandId, { machineId, targetVersion: manifest.version, timer })

    let secureMessage
    try {
      const plainSecret = await this.gateway.machineSecret(machineId)
      const token = await this.terminalService.issueCommandToken(userId, machineId, 'update_agent')
      secureMessage = this.terminalService.signMessage(
        token,
        'update_agent',
        { commandId, version: manifest.version, sha256: binary.sha256, size: binary.size },
        plainSecret!
      )
    } catch (error) {
      this.registry.finishAgentUpdate(commandId)
      reject(`Update konnte nicht signiert werden: ${(error as Error).message}\n`)
      return
    }
    this.registry.commands.track({ commandId, machineId, kind: 'update', userId })

    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'AGENT_UPDATE',
          userId,
          machineId,
          severity: 'info',
          details: JSON.stringify({ commandId, from: machine.agentVersion, to: manifest.version, os, arch: machine.agentArch, sha256: binary.sha256 }),
        },
      })
    } catch {
      // auditing must never block the update
    }

    this.logger.info('UpdateAgentTriggered', { machineId, commandId, from: machine.agentVersion, to: manifest.version })
    agentWs.send(JSON.stringify({ type: 'update_agent', data: secureMessage.data }))
  }

  /** Send a server-generated command result to one browser connection. */
  private sendCommandResult(ws: WebSocket | undefined, machineId: string, commandId: string, output: string, exitCode: number): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    try {
      ws.send(JSON.stringify({ type: 'command_output', machineId, commandId, output, completed: false }))
      ws.send(JSON.stringify({ type: 'command_completed', machineId, commandId, exitCode, timestamp: new Date() }))
    } catch {
      // socket closing
    }
  }

  /**
   * Handle security scan trigger
   */
  private async handleTriggerScan(data: any): Promise<void> {
    const { machineId } = data
    if (!this.registry.isConnected(machineId)) throw new RequestError('agent_offline')
    this.logger.info('ScanTriggered', { machineId })
    this.registry.getMachine(machineId)!.send(JSON.stringify({ type: 'trigger_scan', data: {} }))
  }

  /** Shells end with the browser connection they were opened from. */
  private endTerminals(ws: WebSocket, reason: 'closed' | 'access_revoked'): void {
    for (const sessionId of this.registry.terminalSessionsOwnedBy(ws)) this.terminals.end(sessionId, reason)
  }
}
