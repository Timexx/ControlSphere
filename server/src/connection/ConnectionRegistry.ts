import { WebSocket } from 'ws'
import type { UserRole } from '../lib/authorization'
import { CommandTracker } from './CommandTracker'

export interface MachineConnectionInfo {
  socket: WebSocket
  /** Optional messages the agent understands (empty for older agents). */
  features: Set<string>
}

export interface TerminalSessionInfo {
  machineId: string
  /** Browser socket that opened the session; output goes only there. */
  owner?: WebSocket
  /** Runs while the agent is gone. */
  timer?: NodeJS.Timeout
}

export type MachineAccess = 'all' | Set<string>

export interface WebClientSessionInfo {
  userId: string
  username?: string
  role: UserRole
  /** Machines this client may see; refreshed periodically by the web manager. */
  machineAccess: MachineAccess
  accessLoadedAt: number
  /** Login session behind this socket, and when its cookie expires (Unix seconds). */
  sid?: string
  sessionExp?: number
}

/** Extract the machine a broadcast payload belongs to (null = not machine-scoped). */
export function machineIdOfEvent(data: any): string | null {
  if (!data || typeof data !== 'object') return null
  if (typeof data.machineId === 'string' && data.machineId) return data.machineId
  if (data.machine && typeof data.machine.id === 'string') return data.machine.id
  return null
}

export class ConnectionRegistry {
  readonly commands = new CommandTracker()
  private machineConnections = new Map<string, MachineConnectionInfo>()
  private terminalSessions = new Map<string, TerminalSessionInfo>()
  private webClientSessions = new Map<WebSocket, WebClientSessionInfo>()

  setMachine(machineId: string, socket: WebSocket, features: string[] = []): void {
    this.machineConnections.set(machineId, { socket, features: new Set(features) })
  }

  isConnected(machineId: string): boolean {
    return this.getMachine(machineId)?.readyState === WebSocket.OPEN
  }

  supports(machineId: string, feature: string): boolean {
    return this.machineConnections.get(machineId)?.features.has(feature) ?? false
  }

  getMachine(machineId: string): WebSocket | null {
    return this.machineConnections.get(machineId)?.socket ?? null
  }

  /** True if `socket` is the currently registered connection for `machineId`. */
  isCurrentMachineSocket(machineId: string, socket: WebSocket): boolean {
    return this.machineConnections.get(machineId)?.socket === socket
  }

  /**
   * Forgets the connection only. Commands and terminals outlive a short
   * interruption, see CommandTracker and TerminalLifecycle.
   */
  deleteMachine(machineId: string): void {
    this.machineConnections.delete(machineId)
  }

  setTerminalSession(sessionId: string, machineId: string, owner?: WebSocket): void {
    this.terminalSessions.set(sessionId, { machineId, owner })
  }

  getTerminalSession(sessionId: string): string | undefined {
    return this.terminalSessions.get(sessionId)?.machineId
  }

  getTerminalOwner(sessionId: string): WebSocket | undefined {
    return this.terminalSessions.get(sessionId)?.owner
  }

  deleteTerminalSession(sessionId: string): void {
    this.setTerminalTimer(sessionId, undefined)
    this.terminalSessions.delete(sessionId)
  }

  setTerminalTimer(sessionId: string, timer: NodeJS.Timeout | undefined): void {
    const info = this.terminalSessions.get(sessionId)
    if (!info) {
      clearTimeout(timer)
      return
    }
    clearTimeout(info.timer)
    info.timer = timer
  }

  terminalSessionsOf(machineId: string): string[] {
    return this.findTerminals((info) => info.machineId === machineId)
  }

  terminalSessionsOwnedBy(ws: WebSocket): string[] {
    return this.findTerminals((info) => info.owner === ws)
  }

  private findTerminals(match: (info: TerminalSessionInfo) => boolean): string[] {
    return Array.from(this.terminalSessions).filter(([, info]) => match(info)).map(([id]) => id)
  }

  // ── agent self-updates in flight (commandId → info) ─────────────────────
  private agentUpdates = new Map<string, { machineId: string; targetVersion: string; timer: NodeJS.Timeout }>()

  startAgentUpdate(commandId: string, info: { machineId: string; targetVersion: string; timer: NodeJS.Timeout }): void {
    this.agentUpdates.set(commandId, info)
  }

  hasPendingAgentUpdate(machineId: string): boolean {
    for (const info of this.agentUpdates.values()) {
      if (info.machineId === machineId) return true
    }
    return false
  }

  /** Marks an update as finished. Returns true if it was still pending. */
  finishAgentUpdate(commandId: string): boolean {
    const info = this.agentUpdates.get(commandId)
    if (!info) return false
    clearTimeout(info.timer)
    this.agentUpdates.delete(commandId)
    return true
  }

  setWebClient(ws: WebSocket, info: WebClientSessionInfo): void {
    this.webClientSessions.set(ws, info)
  }

  getWebClient(ws: WebSocket): WebClientSessionInfo | undefined {
    return this.webClientSessions.get(ws)
  }

  updateWebClient(ws: WebSocket, patch: Partial<WebClientSessionInfo>): void {
    const cur = this.webClientSessions.get(ws)
    if (cur) this.webClientSessions.set(ws, { ...cur, ...patch })
  }

  deleteWebClient(ws: WebSocket): void {
    this.webClientSessions.delete(ws)
    for (const sessionId of this.terminalSessionsOwnedBy(ws)) this.deleteTerminalSession(sessionId)
  }

  listWebClients(): Iterable<WebSocket> {
    return this.webClientSessions.keys()
  }

  listWebClientEntries(): Iterable<[WebSocket, WebClientSessionInfo]> {
    return this.webClientSessions.entries()
  }

  /** Whether a web client may receive events for `machineId`. */
  canClientSeeMachine(ws: WebSocket, machineId: string): boolean {
    const info = this.webClientSessions.get(ws)
    if (!info) return false
    if (info.machineAccess === 'all') return true
    return info.machineAccess.has(machineId)
  }

  /**
   * Send an event to web clients. Machine-scoped events (payload has
   * `machineId` or `machine.id`) only reach clients with access to that
   * machine; everything else goes to all authenticated clients. Audit entries
   * are for admins only, like the audit page.
   */
  broadcastToWebClients(data: any): void {
    const machineId = machineIdOfEvent(data)
    const adminOnly = data?.type === 'audit_log'
    const message = JSON.stringify(data)
    for (const [ws, info] of this.webClientSessions.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue
      if (adminOnly && info.role !== 'admin') continue
      if (machineId && info.machineAccess !== 'all' && !info.machineAccess.has(machineId)) continue
      try {
        ws.send(message)
      } catch {
        // socket closing; cleanup happens in the close handler
      }
    }
  }

  listAgentSockets(): WebSocket[] {
    return Array.from(this.machineConnections.values()).map(info => info.socket)
  }
}
