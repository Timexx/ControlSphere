import { WebSocket } from 'ws'
import { IncomingMessage } from 'http'
import { PrismaClient } from '@prisma/client'
import crypto from 'crypto'
import { isIP } from 'net'
import { orchestrator } from '../lib/orchestrator'
import { realtimeEvents } from '../lib/realtime-events'
import { ConnectionRegistry } from './ConnectionRegistry'
import type { TrackedCommand } from './CommandTracker'
import { TerminalLifecycle, type TerminalEndReason } from './TerminalLifecycle'
import { ILogger } from '../types/logger'
import { MessageParser } from '../protocol/parser/MessageParser'
import { MessageValidator } from '../protocol/validator/MessageValidator'
import { MessageRouter } from '../protocol/router/MessageRouter'
import { OutputNormalizer } from '../protocol/normalizer/OutputNormalizer'
import { SecureRemoteTerminalService } from '../domain/services/SecureRemoteTerminalService'
import { SecretEncryptionService } from '../infrastructure/crypto/SecretEncryptionService'
import { stateCache } from '../lib/state-cache'

/** More unsent output than this per browser is skipped, else the server runs out of memory. */
const MAX_BROWSER_BACKLOG = 4 * 1024 * 1024

function parseInterval(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

const HEARTBEAT_STATUS_INTERVAL_MS = parseInterval(process.env.HEARTBEAT_STATUS_INTERVAL_MS, 10000)
const HEARTBEAT_METRICS_INTERVAL_MS = parseInterval(process.env.HEARTBEAT_METRICS_INTERVAL_MS, 15000)
const HEARTBEAT_PORTS_INTERVAL_MS = parseInterval(process.env.HEARTBEAT_PORTS_INTERVAL_MS, 60000)
const HEARTBEAT_BROADCAST_INTERVAL_MS = parseInterval(process.env.HEARTBEAT_BROADCAST_INTERVAL_MS, 5000)

function hashSecretKey(secretKey: string): string {
  return crypto.createHash('sha256').update(secretKey).digest('hex')
}

function sanitizeData(data: any): any {
  const { secretKey, password, token, ...safe } = data
  return safe
}

function sanitizeMachine(machine: any): any {
  if (!machine) return machine
  const { secretKey, secretKeyHash, ...safeMachine } = machine
  return safeMachine
}

async function updatePorts(prisma: PrismaClient, machineId: string, ports: any[]): Promise<void> {
  // Batch all port upserts + stale cleanup in a single transaction
  const upsertOps = ports.map((portData) =>
    prisma.port.upsert({
      where: {
        machineId_port_proto: {
          machineId,
          port: portData.port,
          proto: portData.proto
        }
      },
      update: {
        service: portData.service,
        state: portData.state,
        lastSeen: new Date()
      },
      create: {
        machineId,
        port: portData.port,
        proto: portData.proto,
        service: portData.service,
        state: portData.state
      }
    })
  )

  const currentPorts = ports.map((p) => ({ port: p.port, proto: p.proto }))
  const deleteOp = prisma.port.deleteMany({
    where: {
      machineId,
      NOT: { OR: currentPorts },
      lastSeen: { lt: new Date(Date.now() - 120000) }
    }
  })

  await prisma.$transaction([...upsertOps, deleteOp])
}

/**
 * AgentConnectionManager - Manages WebSocket connections from agents
 * 
 * ISO 27001 Compliance:
 * - A.14.2.1: Input Validation - All agent messages validated via Protocol Layer
 * - A.13.1: Network Security - WebSocket connection lifecycle management
 * - A.12.4: Logging - All agent activities logged via orchestrator and realtime events
 * 
 * Architecture:
 * Raw WebSocket Data → Parser → Validator → Router → Handlers → Broadcast
 */
export class AgentConnectionManager {
  private parser: MessageParser
  private validator: MessageValidator
  private router: MessageRouter
  private normalizer: OutputNormalizer
  private secretEncryption: SecretEncryptionService
  private terminals: TerminalLifecycle
  private skippingOutput = new Set<string>()
  private heartbeatState = new Map<string, {
    statusAt: number
    metricsAt: number
    portsAt: number
    broadcastAt: number
  }>()

  constructor(
    private readonly prisma: PrismaClient,
    private readonly registry: ConnectionRegistry,
    private readonly broadcast: (data: any) => void,
    private readonly logger: ILogger,
    terminalService: SecureRemoteTerminalService,
    jwtSecret: string
  ) {
    // Initialize Protocol Layer components for message processing
    this.parser = new MessageParser(logger)
    this.validator = new MessageValidator(logger)
    this.router = new MessageRouter(logger)
    this.normalizer = new OutputNormalizer(logger)
    this.secretEncryption = new SecretEncryptionService(jwtSecret)

    this.terminals = new TerminalLifecycle(registry, terminalService, logger)

    registry.commands.onLost = (command, reason) => {
      this.logger.warn('CommandLost', { commandId: command.commandId, machineId: command.machineId, reason })
      this.finishCommand(command, -1, reason)
    }

    // Register handlers for all message types
    this.registerHandlers()

    // Listen to realtime events for broadcasting
    realtimeEvents.on('security_event', (data: any) => {
      this.broadcast({ type: 'security_event', machineId: data.machineId, event: data.event })
    })
    realtimeEvents.on('audit_log', (data: any) => {
      this.broadcast({ type: 'audit_log', machineId: data.machineId, log: data.log })
    })
    realtimeEvents.on('scan_completed', (data: any) => {
      this.broadcast({
        type: 'scan_completed',
        machineId: data.machineId,
        scanId: data.scanId,
        summary: data.summary,
        timestamp: data.timestamp
      })
    })
    realtimeEvents.on('scan_progress', (data: any) => {
      this.broadcast({
        type: 'scan_progress',
        machineId: data.machineId,
        progress: data.progress
      })
    })
    realtimeEvents.on('vulnerabilities_updated', (data: any) => {
      this.broadcast({ type: 'vulnerabilities_updated', machineId: data.machineId })
    })
    realtimeEvents.on('security_events_resolved', (data: any) => {
      this.broadcast({
        type: 'security_events_resolved',
        machineId: data.machineId,
        resolvedCount: data.resolvedCount,
        timestamp: data.timestamp
      })
    })

    // Start periodic cleanup for stale connections
    // If agents haven't sent heartbeats in 30 seconds, mark them as offline
    this.startStaleConnectionCleanup()
  }

  /**
   * Periodically check for stale agent connections and mark them offline
   * This handles cases where WebSocket close event doesn't fire (hard shutdown, network timeout)
   */
  private startStaleConnectionCleanup(): void {
    const CLEANUP_INTERVAL_MS = parseInterval(process.env.STALE_CONNECTION_CLEANUP_INTERVAL_MS, 15000) // 15 seconds
    const STALE_THRESHOLD_MS = parseInterval(process.env.STALE_CONNECTION_THRESHOLD_MS, 30000) // 30 seconds

    setInterval(async () => {
      try {
        const staleThreshold = new Date(Date.now() - STALE_THRESHOLD_MS)
        
        // Find all machines marked as online but haven't sent heartbeat recently
        const staleMachines = await this.prisma.machine.findMany({
          where: {
            status: 'online',
            lastSeen: {
              lt: staleThreshold
            }
          },
          select: {
            id: true,
            hostname: true,
            lastSeen: true
          }
        })

        if (staleMachines.length > 0) {
          this.logger.info('StaleConnectionsDetected', { 
            count: staleMachines.length,
            machines: staleMachines.map(m => ({ id: m.id, hostname: m.hostname, lastSeen: m.lastSeen }))
          })

          // Mark each stale machine as offline
          for (const machine of staleMachines) {
            await this.prisma.machine.update({
              where: { id: machine.id },
              data: { status: 'offline' }
            })

            // Update state cache
            stateCache.setOffline(machine.id)

            // Broadcast status change
            this.broadcast({
              type: 'machine_status_changed',
              machineId: machine.id,
              status: 'offline'
            })

            // Emit machine_offline event for notification service (email alerts)
            realtimeEvents.emit('machine_offline', { machineId: machine.id, hostname: machine.hostname })

            this.logger.info('MachineMarkedOffline', {
              machineId: machine.id,
              hostname: machine.hostname,
              reason: 'stale_connection',
              lastSeen: machine.lastSeen
            })
          }
        }
      } catch (error) {
        this.logger.error('StaleConnectionCleanupFailed', { error: (error as Error).message })
      }
    }, CLEANUP_INTERVAL_MS)

    this.logger.info('StaleConnectionCleanupStarted', {
      cleanupInterval: CLEANUP_INTERVAL_MS,
      staleThreshold: STALE_THRESHOLD_MS
    })
  }

  /**
   * Register all handlers for different message types
   * ISO 27001 A.14.2.1: Input validation is performed before handler execution
   */
  private registerHandlers(): void {
    this.router.register('register', async (data: any) => {
      await this.handleAgentRegistration(data)
    })

    this.router.register('heartbeat', async (data: any) => {
      await this.handleAgentHeartbeat(data)
    })

    this.router.register('command_response', async (data: any) => {
      await this.handleCommandResponse(data)
    })

    this.router.register('terminal_output', async (data: any) => {
      await this.handleTerminalOutput(data)
    })

    this.router.register('terminal_exit', (data: any) => this.handleTerminalExit(data))

    this.router.register('port_discovery', async (data: any) => {
      await this.handlePortDiscovery(data)
    })

    this.router.register('metrics', async (data: any) => {
      await this.handleMetrics(data)
    })

    this.router.register('security_event', async (data: any) => {
      await this.handleSecurityEvent(data)
    })
  }

  /**
   * Handle WebSocket connection from agent
   * Protocol Layer Integration: Raw data → Parser → Validator → Router → Handlers
   */
  handleConnection = (ws: WebSocket, req: IncomingMessage): void => {
    this.logger.info('AgentConnected', { ip: req.socket.remoteAddress })
    let machineId: string | null = null
    ws.on('message', async (data) => {
      try {
        // Step 1: Parse incoming binary/text data
        const message = this.parser.parse(data)
        if (!message) {
          return
        }

        const messageType = message.data?.type
        if (!messageType) {
          // STRICT PROTOCOL ENFORCEMENT: Reject messages without type field
          // Agents must be updated to use modern protocol
          this.logger.error('MessageMissingTypeRejected', { 
            fields: Object.keys(message.data ?? {}).slice(0, 20),
            reason: 'Modern protocol requires explicit type field. Please update agent.'
          })
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ 
              type: 'error',
              error: 'Protocol violation: type field required',
              action: 'update_agent',
              message: 'This server requires modern protocol. Please update your agent.' 
            }))
            ws.close(1008, 'Protocol version mismatch')
          }
          return
        }

        // Step 2: Validate message against schema
        const validationResult = this.validator.validate(message.data, messageType)
        if (!validationResult.valid) {
          this.logger.error('MessageValidationFailedRejected', { 
            type: messageType, 
            errors: validationResult.errors,
            reason: validationResult.reason
          })
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ 
              type: 'error',
              error: `Validation failed: ${validationResult.errors?.join(', ') || 'Unknown validation error'}`,
              requestType: messageType
            }))
            // Without a registration the agent would sit there unnoticed
            if (messageType === 'register') ws.close(1008, 'Invalid registration')
          }
          return
        }

        // Step 3: Route validated message to handler.
        // SECURITY: a socket is bound to a machine only by a successful
        // `register` (secret key checked against secretKeyHash). Every other
        // message is dropped until then, and the machineId in payloads is
        // always overwritten with the bound one.
        try {
          if (messageType === 'register') {
            const regData = validationResult.data
            const registeredId = await this.handleAgentRegistration(regData, ws)
            if (machineId && machineId !== registeredId && this.registry.isCurrentMachineSocket(machineId, ws)) {
              this.registry.deleteMachine(machineId)
            }
            machineId = registeredId
            this.registry.setMachine(machineId, ws, regData.features)
            this.registry.commands.agentBack(machineId, regData.runningCommands)
            this.terminals.agentBack(machineId, regData.terminals, regData.secretKey)
          } else if (machineId) {
            const enrichedData = { ...validationResult.data, machineId }
            await this.router.route(messageType, enrichedData)
          } else {
            // Agents send `register` first on every connect; heartbeats that race
            // the registration DB write are expected and harmless to drop.
            this.logger.debug('MessageReceivedBeforeRegistration', { type: messageType })
          }
        } catch (error) {
          this.logger.error('MessageHandlingFailed', { type: messageType, error: (error as Error).message })
        }
      } catch (error) {
        this.logger.error('WebSocketMessageError', { error: (error as Error).message })
      }
    })

    ws.on('close', async () => {
      this.logger.info('AgentDisconnected', { machineId: machineId ?? 'unknown' })
      // Only the socket that is still the machine's active connection may mark
      // it offline – a stale socket closing after a reconnect must not.
      if (machineId && this.registry.isCurrentMachineSocket(machineId, ws)) {
        this.registry.deleteMachine(machineId)
        this.registry.commands.agentLost(machineId)
        this.terminals.agentLost(machineId)
        try {
          const machine = await this.prisma.machine.update({
            where: { id: machineId },
            data: { status: 'offline' },
            select: { hostname: true },
          })
          stateCache.setOffline(machineId)
          this.broadcast({ type: 'machine_status_changed', machineId, status: 'offline' })
          // Emit notification event for machine going offline
          realtimeEvents.emit('machine_offline', { machineId, hostname: machine.hostname })
        } catch (error) {
          this.logger.error('AgentDisconnectUpdateFailed', { error: (error as Error).message })
        }
      }
    })

    ws.on('error', (error) => {
      this.logger.error('AgentSocketError', { error: (error as Error).message })
    })
  }

  /**
   * Handle agent registration
   * ISO 27001 A.14.2.1: Validates secretKey format and sanitizes before storage
   */
  private async handleAgentRegistration(data: any, ws?: WebSocket): Promise<string> {
    if (!data.secretKey || !/^[a-f0-9]{64}$/i.test(data.secretKey)) {
      if (ws) {
        ws.send(JSON.stringify({ type: 'error', error: 'Invalid secret key format' }))
        ws.close(1008, 'Invalid credentials')
      }
      throw new Error('Invalid secret key format')
    }

    let cleanIP = data.ip
    // Agents send their hostname when they cannot find their address
    if (!isIP(cleanIP ?? '') || cleanIP.includes('::ffff:')) {
      cleanIP = (ws as any)?._socket?.remoteAddress ?? cleanIP
    }
    if (cleanIP && cleanIP.startsWith('::ffff:')) {
    cleanIP = cleanIP.substring(7)
  }

  const secretKeyHash = hashSecretKey(data.secretKey)
  const encryptedSecret = this.secretEncryption.encrypt(data.secretKey)

  try {
    // SECURITY: identify the machine by its secret only. A hostname/IP match is
    // accepted only for legacy records that never stored a key hash; otherwise
    // anyone knowing hostname + IP could re-key and take over the machine.
    let machine = await this.prisma.machine.findFirst({
      where: { secretKeyHash }
    })
    if (!machine) {
      const sameHost = await this.prisma.machine.findFirst({
        where: { hostname: data.hostname, ip: cleanIP }
      })
      if (sameHost && sameHost.secretKeyHash) {
        this.logger.warn('AgentRegistrationKeyMismatch', {
          machineId: sameHost.id,
          hostname: data.hostname,
          ip: cleanIP
        })
        if (ws) {
          ws.send(JSON.stringify({ type: 'error', error: 'Secret key does not match the registered machine' }))
          ws.close(1008, 'Invalid credentials')
        }
        throw new Error('Secret key mismatch for existing machine')
      }
      machine = sameHost
    }

    if (machine) {
      machine = await this.prisma.machine.update({
        where: { id: machine.id },
        data: {
          hostname: data.hostname,
          ip: cleanIP,
          osInfo: data.osInfo ? JSON.stringify(data.osInfo) : undefined,
          agentVersion: data.agentVersion ?? null,
          agentArch: data.arch ?? null,
          status: 'online',
          lastSeen: new Date(),
          secretKey: encryptedSecret, // Store ENCRYPTED secret for HMAC operations
          secretKeyHash // Keep hash for authentication
        }
      })
      this.broadcast({ type: 'machine_status_changed', machineId: machine.id, status: 'online' })
      stateCache.upsertMachine({
        id: machine.id, hostname: machine.hostname, ip: machine.ip,
        osInfo: machine.osInfo, agentVersion: (machine as any).agentVersion ?? null, agentArch: (machine as any).agentArch ?? null,
        status: machine.status, lastSeen: machine.lastSeen,
        notes: (machine as any).notes ?? null, createdAt: machine.createdAt, updatedAt: machine.updatedAt,
      })
    } else {
      machine = await this.prisma.machine.create({
        data: {
          hostname: data.hostname,
          ip: cleanIP,
          osInfo: data.osInfo ? JSON.stringify(data.osInfo) : '{}',
          agentVersion: data.agentVersion ?? null,
          agentArch: data.arch ?? null,
          secretKey: encryptedSecret, // Store ENCRYPTED secret for HMAC operations
          secretKeyHash,
          status: 'online'
        }
      })
      this.broadcast({ type: 'machine_registered', machine: sanitizeMachine(machine) })
      stateCache.upsertMachine({
        id: machine.id, hostname: machine.hostname, ip: machine.ip,
        osInfo: machine.osInfo, agentVersion: (machine as any).agentVersion ?? null, agentArch: (machine as any).agentArch ?? null,
        status: machine.status, lastSeen: machine.lastSeen,
        notes: (machine as any).notes ?? null, createdAt: machine.createdAt, updatedAt: machine.updatedAt,
      })
      // Emit notification event for new agent registration
      realtimeEvents.emit('agent_registered', { machineId: machine.id, hostname: machine.hostname })
    }      if (ws) {
        ws.send(JSON.stringify({ type: 'registered', machineId: machine.id }))
      }

      this.logger.info('AgentRegistered', { machineId: machine.id, hostname: data.hostname })
      return machine.id
    } catch (error) {
      this.logger.error('AgentRegistrationFailed', { error: (error as Error).message, data: sanitizeData(data) })
      throw error
    }
  }

  /**
   * Handle agent heartbeat
   * ISO 27001 A.13.1: Validates heartbeat structure
   */
  private async handleAgentHeartbeat(data: any): Promise<void> {
    const machineId = data.machineId
    if (!machineId) {
      this.logger.warn('HeartbeatMissingMachineId')
      return
    }

    try {
      const now = Date.now()
      const state = this.heartbeatState.get(machineId) || {
        statusAt: 0,
        metricsAt: 0,
        portsAt: 0,
        broadcastAt: 0
      }

      if (now - state.statusAt >= HEARTBEAT_STATUS_INTERVAL_MS) {
        await this.prisma.machine.update({
          where: { id: machineId },
          data: { status: 'online', lastSeen: new Date() }
        })
        const wasOnline = stateCache.getMachine(machineId)?.status === 'online'
        stateCache.updateMachineStatus(machineId, 'online', new Date())
        state.statusAt = now
        // Marked offline by the cleanup while the connection was only stuck
        if (!wasOnline) this.broadcast({ type: 'machine_status_changed', machineId, status: 'online' })
      }

      if (data.metrics && typeof data.metrics === 'object' && now - state.metricsAt >= HEARTBEAT_METRICS_INTERVAL_MS) {
        await this.prisma.metric.create({
          data: {
            machineId,
            cpuUsage: data.metrics.cpuUsage || 0,
            ramUsage: data.metrics.ramUsage || 0,
            ramTotal: data.metrics.ramTotal || 0,
            ramUsed: data.metrics.ramUsed || 0,
            diskUsage: data.metrics.diskUsage || 0,
            diskTotal: data.metrics.diskTotal || 0,
            diskUsed: data.metrics.diskUsed || 0,
            disks: data.metrics.disks || null, // Store per-disk array
            uptime: data.metrics.uptime || 0
          }
        })
        stateCache.updateMetric(machineId, {
          cpuUsage: data.metrics.cpuUsage || 0,
          ramUsage: data.metrics.ramUsage || 0,
          ramTotal: data.metrics.ramTotal || 0,
          ramUsed: data.metrics.ramUsed || 0,
          diskUsage: data.metrics.diskUsage || 0,
          diskTotal: data.metrics.diskTotal || 0,
          diskUsed: data.metrics.diskUsed || 0,
          disks: data.metrics.disks || null,
          uptime: data.metrics.uptime || 0
        })
        state.metricsAt = now
      }

      if (Array.isArray(data.ports) && data.ports.length > 0 && now - state.portsAt >= HEARTBEAT_PORTS_INTERVAL_MS) {
        await updatePorts(this.prisma, machineId, data.ports)
        stateCache.updatePorts(machineId, data.ports.map((p: any) => ({
          port: p.port, proto: p.proto, service: p.service, state: p.state
        })))
        state.portsAt = now
      }

      if (now - state.broadcastAt >= HEARTBEAT_BROADCAST_INTERVAL_MS) {
        this.broadcast({ type: 'machine_heartbeat', machineId, timestamp: new Date() })
        state.broadcastAt = now
      }

      this.heartbeatState.set(machineId, state)
    } catch (error) {
      this.logger.warn('HeartbeatProcessingFailed', { machineId, error: (error as Error).message })
    }
  }

  /**
   * Handle command response from agent
   * Uses OutputNormalizer to clean output
   */
  private handleCommandResponse(data: any): void {
    const { commandId, machineId, output, exitCode, completed, reason } = data

    // Only commands this server has sent, and only from the machine they were
    // sent to. Anything else is a repeated or late answer.
    const command = this.registry.commands.get(commandId)
    if (!command) {
      this.logger.debug('CommandResponseUnknown', { commandId, machineId })
      return
    }
    if (command.machineId !== machineId) {
      this.logger.warn('CommandResponseMachineMismatch', { commandId, machineId, expected: command.machineId })
      return
    }

    const { text } = this.normalizer.normalize(output)
    if (text) {
      if (command.kind === 'job') orchestrator.handleOutput(commandId, text)
      else this.broadcast({ type: 'command_output', machineId, commandId, output: text, completed: false })
    }

    if (completed) {
      this.registry.commands.finish(commandId)
      this.registry.finishAgentUpdate(commandId)
      this.finishCommand(command, exitCode ?? 0, reason)
    }
  }

  /** Report the end of a command to whoever started it. */
  private finishCommand(command: TrackedCommand, exitCode: number, reason?: string): void {
    const { commandId, machineId, kind, power } = command
    // Older agents answer -1 to a reboot, others vanish before they can answer
    if (power && (exitCode === -1 || reason === 'agent_stopped') && reason !== 'cancelled' && reason !== 'no_response') {
      exitCode = 0
      reason = undefined
    }
    if (kind === 'job') {
      void orchestrator.handleFinished(commandId, exitCode, reason)
      return
    }
    this.broadcast({
      type: 'command_completed', machineId, commandId, exitCode, ...(reason ? { reason } : {}), timestamp: new Date(),
    })
  }

  /**
   * Handle terminal output from agent.
   *
   * Passed on unchanged to xterm.js, which handles control characters itself
   * (the OutputNormalizer would remove some), and only to the browser socket
   * that opened the session.
   */
  private handleTerminalOutput(data: any): void {
    const { sessionId, machineId, output } = data

    // The session must belong to this agent's machine and have a live owner.
    if (this.registry.getTerminalSession(sessionId) !== machineId) {
      this.logger.debug('TerminalOutputUnknownSession', { sessionId, machineId })
      return
    }
    const owner = this.registry.getTerminalOwner(sessionId)
    if (!output || owner?.readyState !== WebSocket.OPEN) return

    let text = output
    if ((owner.bufferedAmount ?? 0) > MAX_BROWSER_BACKLOG) {
      if (!this.skippingOutput.has(sessionId)) this.logger.warn('TerminalOutputSkipped', { sessionId, machineId })
      this.skippingOutput.add(sessionId)
      return
    }
    if (this.skippingOutput.delete(sessionId)) text = `\r\n[… Ausgabe übersprungen, die Verbindung war zu langsam …]\r\n${output}`
    owner.send(JSON.stringify({ type: 'terminal_output', machineId, sessionId, output: text, timestamp: new Date() }))
  }

  private handleTerminalExit(data: any): void {
    const { sessionId, machineId, exitCode, error } = data
    if (this.registry.getTerminalSession(sessionId) !== machineId) return
    const reason: TerminalEndReason = data.reason === 'spawn_failed' || data.reason === 'closed' ? data.reason : 'exited'
    this.skippingOutput.delete(sessionId)
    this.terminals.end(sessionId, reason, { exitCode, error: error?.slice(0, 300), agentDone: true })
  }

  /**
   * Handle port discovery data from agent
   * ISO 27001 A.13.1: Validates port information
   */
  private async handlePortDiscovery(data: any): Promise<void> {
    const { machineId, ports } = data

    if (!machineId || !Array.isArray(ports)) {
      this.logger.warn('PortDiscoveryInvalidData', { machineId, portsArray: Array.isArray(ports) })
      return
    }

    try {
      await updatePorts(this.prisma, machineId, ports)
      this.broadcast({
        type: 'ports_updated',
        machineId,
        portCount: ports.length,
        timestamp: new Date()
      })
      this.logger.debug('PortDiscoveryProcessed', { machineId, portCount: ports.length })
    } catch (error) {
      this.logger.error('PortDiscoveryFailed', { machineId, error: (error as Error).message })
    }
  }

  /**
   * Handle metrics submission from agent
   * ISO 27001 A.13.1: Validates metrics structure
   */
  private async handleMetrics(data: any): Promise<void> {
    const { machineId, metrics } = data

    if (!machineId || typeof metrics !== 'object') {
      this.logger.warn('MetricsInvalidData', { machineId })
      return
    }

    try {
      const now = Date.now()
      const state = this.heartbeatState.get(machineId) || {
        statusAt: 0,
        metricsAt: 0,
        portsAt: 0,
        broadcastAt: 0
      }
      if (now - state.metricsAt < HEARTBEAT_METRICS_INTERVAL_MS) {
        return
      }

      await this.prisma.metric.create({
        data: {
          machineId,
          cpuUsage: metrics.cpuUsage || 0,
          ramUsage: metrics.ramUsage || 0,
          ramTotal: metrics.ramTotal || 0,
          ramUsed: metrics.ramUsed || 0,
          diskUsage: metrics.diskUsage || 0,
          diskTotal: metrics.diskTotal || 0,
          diskUsed: metrics.diskUsed || 0,
          disks: metrics.disks || null, // Store per-disk array
          uptime: metrics.uptime || 0
        }
      })
      state.metricsAt = now
      this.heartbeatState.set(machineId, state)
      this.logger.debug('MetricsProcessed', { machineId })
    } catch (error) {
      this.logger.warn('MetricsProcessingFailed', { machineId, error: (error as Error).message })
    }
  }

  /**
   * Handle security events from agent
   * ISO 27001 A.12.4: Logs all security events for audit trail
   */
  private async handleSecurityEvent(data: any): Promise<void> {
    const { machineId, eventType, details } = data

    if (!machineId || !eventType) {
      this.logger.warn('SecurityEventMissingFields', { machineId, eventType })
      return
    }

    try {
      realtimeEvents.emit('security_event', {
        machineId,
        event: { type: eventType, details, timestamp: new Date() }
      })
      this.logger.info('SecurityEventReceived', { machineId, eventType, timestamp: new Date() })
    } catch (error) {
      this.logger.error('SecurityEventProcessingFailed', { machineId, error: (error as Error).message })
    }
  }
}
