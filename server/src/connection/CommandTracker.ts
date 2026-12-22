/**
 * Commands that were sent to an agent and not answered yet.
 *
 * Guarantees that every command ends: by the agent's answer, or by one call
 * of `onLost` when the agent stays silent, disappears or has restarted.
 */

export type CommandKind = 'web' | 'job' | 'update'

export type LostReason = 'no_response' | 'agent_disconnected' | 'agent_restarted' | 'cancelled'

export interface TrackedCommand {
  commandId: string
  machineId: string
  /** `update` replaces the agent itself and has its own timeout. */
  kind: CommandKind
  userId?: string
  /** Shuts the machine down or restarts it: losing the agent is the expected result. */
  power?: boolean
}

/** Agent limit plus the time for killing and reporting. */
export const RESPONSE_MARGIN_MS = 60_000
/** How long an agent may be gone before its commands count as lost. */
export const RECONNECT_GRACE_MS = 60_000
export const CANCEL_LIMIT_MS = 20_000

interface Entry extends TrackedCommand {
  deadline?: NodeJS.Timeout
  gone?: NodeJS.Timeout
}

export class CommandTracker {
  private readonly entries = new Map<string, Entry>()

  /** Called once per lost command, after it was removed. */
  onLost: (command: TrackedCommand, reason: LostReason) => void = () => {}

  /** False if the id is in use. */
  track(command: TrackedCommand, timeoutMs?: number): boolean {
    if (this.entries.has(command.commandId)) return false
    const entry: Entry = { ...command }
    this.entries.set(command.commandId, entry)
    if (timeoutMs) {
      entry.deadline = this.later(command.commandId, timeoutMs + RESPONSE_MARGIN_MS, 'no_response')
    }
    return true
  }

  get(commandId: string): TrackedCommand | undefined {
    return this.entries.get(commandId)
  }

  /** Removes the command; undefined if it was not open. */
  finish(commandId: string): TrackedCommand | undefined {
    const entry = this.entries.get(commandId)
    if (!entry) return undefined
    clearTimeout(entry.deadline)
    clearTimeout(entry.gone)
    this.entries.delete(commandId)
    return entry
  }

  /** The agent was asked to stop the command and has a short time to confirm. */
  cancelling(commandId: string): void {
    const entry = this.entries.get(commandId)
    if (!entry) return
    clearTimeout(entry.deadline)
    entry.deadline = this.later(commandId, CANCEL_LIMIT_MS, 'cancelled')
  }

  agentLost(machineId: string): void {
    for (const entry of this.of(machineId)) {
      entry.gone ??= this.later(entry.commandId, RECONNECT_GRACE_MS, 'agent_disconnected')
    }
  }

  /**
   * The agent is registered again. `known` lists the commands it is still
   * working on or about to answer; older agents do not send it.
   */
  agentBack(machineId: string, known?: string[]): void {
    for (const entry of this.of(machineId)) {
      clearTimeout(entry.gone)
      entry.gone = undefined
      if (known && !known.includes(entry.commandId)) this.lose(entry.commandId, 'agent_restarted')
    }
  }

  private of(machineId: string): Entry[] {
    return Array.from(this.entries.values()).filter((e) => e.machineId === machineId && e.kind !== 'update')
  }

  private later(commandId: string, ms: number, reason: LostReason): NodeJS.Timeout {
    const timer = setTimeout(() => this.lose(commandId, reason), ms)
    timer.unref?.()
    return timer
  }

  private lose(commandId: string, reason: LostReason): void {
    const command = this.finish(commandId)
    if (command) this.onLost(command, reason)
  }
}
