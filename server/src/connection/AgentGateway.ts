import { PrismaClient } from '@prisma/client'
import { ILogger } from '../types/logger'
import { ConnectionRegistry } from './ConnectionRegistry'
import type { CommandKind } from './CommandTracker'
import { SecureRemoteTerminalService } from '../domain/services/SecureRemoteTerminalService'
import { SecretEncryptionService } from '../infrastructure/crypto/SecretEncryptionService'
import { criticalReason } from '../lib/critical-commands'

/** Why a message did not reach the agent; sent to the browser as `code`. */
export type DispatchError =
  | 'agent_offline'
  | 'machine_key_missing'
  | 'duplicate_command'
  | 'dispatch_failed'
  | 'agent_too_old'

export const DEFAULT_COMMAND_TIMEOUT_SECONDS = 600
export const MAX_COMMAND_TIMEOUT_SECONDS = 6 * 3600

export interface CommandRequest {
  machineId: string
  commandId: string
  command: string
  timeoutSeconds?: number
  userId: string
  kind: CommandKind
}

/** Signs commands with the machine's key and sends them; used by browser commands and jobs. */
export class AgentGateway {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly registry: ConnectionRegistry,
    private readonly terminalService: SecureRemoteTerminalService,
    private readonly encryption: () => Promise<SecretEncryptionService>,
    private readonly logger: ILogger
  ) {}

  /** Decrypted key of the machine, or null. */
  async machineSecret(machineId: string): Promise<string | null> {
    const machine = await this.prisma.machine.findUnique({ where: { id: machineId }, select: { secretKey: true } })
    if (!machine?.secretKey) return null
    return (await this.encryption()).decrypt(machine.secretKey)
  }

  async sendCommand(request: CommandRequest): Promise<DispatchError | null> {
    const { machineId, commandId, command, userId, kind } = request
    const timeoutSeconds = request.timeoutSeconds ?? DEFAULT_COMMAND_TIMEOUT_SECONDS
    const error = await this.send(machineId, userId, 'execute_command', { commandId, command, timeoutSeconds }, () =>
      this.registry.commands.track(
        { commandId, machineId, kind, userId, power: criticalReason(command) === 'power' },
        timeoutSeconds * 1000
      ) ? null : 'duplicate_command'
    )
    if (error === 'dispatch_failed') this.registry.commands.finish(commandId)
    if (error) this.logger.warn('CommandNotSent', { machineId, commandId, reason: error })
    else this.logger.info('CommandSent', { machineId, commandId, kind, commandLength: command.length, timeoutSeconds })
    return error
  }

  async cancelCommand(machineId: string, commandId: string, userId: string): Promise<DispatchError | null> {
    if (this.registry.isConnected(machineId) && !this.registry.supports(machineId, 'cancel_command')) return 'agent_too_old'
    const error = await this.send(machineId, userId, 'cancel_command', { commandId })
    if (!error) this.registry.commands.cancelling(commandId)
    return error
  }

  /** Asks the agent for a security scan. One that is running already goes on. */
  async triggerScan(machineId: string, userId: string): Promise<DispatchError | null> {
    const error = await this.send(machineId, userId, 'trigger_scan', {})
    if (error) this.logger.warn('ScanNotTriggered', { machineId, reason: error })
    else this.logger.info('ScanTriggered', { machineId })
    return error
  }

  private async send(
    machineId: string,
    userId: string,
    type: 'execute_command' | 'cancel_command' | 'trigger_scan',
    payload: Record<string, unknown>,
    beforeSend: () => DispatchError | null = () => null
  ): Promise<DispatchError | null> {
    if (!this.registry.isConnected(machineId)) return 'agent_offline'
    const secret = await this.machineSecret(machineId)
    if (!secret) return 'machine_key_missing'
    const token = await this.terminalService.issueCommandToken(userId, machineId, type)
    const message = this.terminalService.signMessage(token, type, payload, secret)
    // The agent may have gone while the key was loaded
    const socket = this.registry.getMachine(machineId)
    if (!socket || !this.registry.isConnected(machineId)) return 'agent_offline'
    const refused = beforeSend()
    if (refused) return refused
    try {
      socket.send(JSON.stringify({ type, data: message.data }))
      return null
    } catch (error) {
      this.logger.error('AgentSendFailed', { machineId, type, error: (error as Error).message })
      return 'dispatch_failed'
    }
  }
}

const shared = globalThis as typeof globalThis & { __agentGateway?: AgentGateway }

/** API routes live in another bundle of the same process. */
export function shareAgentGateway(gateway: AgentGateway): void {
  shared.__agentGateway = gateway
}

/** Undefined while the server is still starting. */
export function sharedAgentGateway(): Pick<AgentGateway, 'triggerScan'> | undefined {
  return shared.__agentGateway
}
