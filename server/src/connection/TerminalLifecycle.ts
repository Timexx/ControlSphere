import { WebSocket } from 'ws'
import { ILogger } from '../types/logger'
import { ConnectionRegistry } from './ConnectionRegistry'
import { RECONNECT_GRACE_MS } from './CommandTracker'
import { SecureRemoteTerminalService } from '../domain/services/SecureRemoteTerminalService'

export type TerminalEndReason =
  | 'exited'          // the shell ended by itself
  | 'closed'          // closed in the browser
  | 'spawn_failed'
  | 'idle'            // no input for too long
  | 'max_age'
  | 'agent_offline'   // agent gone for longer than the grace period
  | 'agent_restarted'
  | 'access_revoked'

/** Ends terminal sessions in one place, so that browser, agent and server agree. */
export class TerminalLifecycle {
  constructor(
    private readonly registry: ConnectionRegistry,
    private readonly terminalService: SecureRemoteTerminalService,
    private readonly logger: ILogger
  ) {}

  end(sessionId: string, reason: TerminalEndReason, extra: { exitCode?: number; error?: string; agentDone?: boolean } = {}): void {
    const machineId = this.registry.getTerminalSession(sessionId)
    const owner = this.registry.getTerminalOwner(sessionId)
    this.registry.deleteTerminalSession(sessionId)
    if (!extra.agentDone) this.terminalService.sendToAgent(sessionId, 'terminal_close', {})
    void this.terminalService.endSession(sessionId, reason)
    if (!machineId) return
    this.logger.info('TerminalEnded', { sessionId, machineId, reason })
    this.notify(owner, {
      type: 'terminal_exit', machineId, sessionId, reason,
      ...(extra.exitCode !== undefined ? { exitCode: extra.exitCode } : {}),
      ...(extra.error ? { error: extra.error } : {}),
    })
  }

  /** Short interruptions leave the shell running on the machine. */
  agentLost(machineId: string): void {
    for (const sessionId of this.registry.terminalSessionsOf(machineId)) {
      this.status(sessionId, machineId, 'agent_offline')
      const timer = setTimeout(() => this.end(sessionId, 'agent_offline', { agentDone: true }), RECONNECT_GRACE_MS)
      timer.unref?.()
      this.registry.setTerminalTimer(sessionId, timer)
    }
  }

  /**
   * `open` lists the shells the agent still has. Older agents do not send it
   * and cannot say what became of a shell, so theirs are ended.
   */
  agentBack(machineId: string, open: string[] | undefined, agentSecret: string): void {
    const known = new Set(this.registry.terminalSessionsOf(machineId))
    for (const sessionId of known) {
      this.registry.setTerminalTimer(sessionId, undefined)
      if (open?.includes(sessionId)) this.status(sessionId, machineId, 'connected')
      else this.end(sessionId, 'agent_restarted', { agentDone: true })
    }
    // Shells whose browser left in the meantime
    for (const sessionId of open ?? []) {
      if (known.has(sessionId)) continue
      const message = this.terminalService.signMessage({ sessionId, machineId }, 'terminal_close', {}, agentSecret)
      this.registry.getMachine(machineId)?.send(JSON.stringify({ type: 'terminal_close', data: message.data }))
    }
  }

  private status(sessionId: string, machineId: string, status: 'connected' | 'agent_offline'): void {
    this.notify(this.registry.getTerminalOwner(sessionId), { type: 'terminal_status', machineId, sessionId, status })
  }

  private notify(owner: WebSocket | undefined, event: Record<string, unknown>): void {
    if (owner?.readyState !== WebSocket.OPEN) return
    try {
      owner.send(JSON.stringify(event))
    } catch {
      // socket closing
    }
  }
}
