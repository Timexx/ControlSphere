import type { RealtimeMessage } from '@/components/RealtimeProvider'
import type { TerminalTarget } from './tabs'

/** Only the tail of the output is kept (UTF-16 units) */
const MAX_OUTPUT = 1024 * 1024

/** Collects the output of an update, so that a tab opened later shows it from the start. */
export class OutputLog {
  private chunks: string[] = []
  private size = 0
  private writers = new Set<(text: string) => void>()

  constructor(private readonly limit = MAX_OUTPUT) {}

  append(output: string): void {
    // Commands run without a terminal, which would add the carriage return
    const text = output.replace(/\r?\n/g, '\r\n')
    this.chunks.push(text)
    this.size += text.length
    while (this.size > this.limit && this.chunks.length > 1) this.size -= this.chunks.shift()!.length
    this.writers.forEach((write) => write(text))
  }

  /** Repeats what there is so far, then passes on everything new. */
  attach(write: (text: string) => void): () => void {
    if (this.chunks.length) write(this.chunks.join(''))
    this.writers.add(write)
    return () => {
      this.writers.delete(write)
    }
  }
}

/** `unknown`: the connection was lost and the end may have been missed */
export type UpdateState = 'running' | 'cancelling' | 'finished' | 'refused' | 'unknown'

export interface UpdateRun {
  commandId: string
  target: TerminalTarget
  /** What is installed, e.g. "51 security updates" */
  label: string
  state: UpdateState
  exitCode: number | null
  reason: string | null
  errorCode: string | null
  log: OutputLog
}

export const isActive = (run: UpdateRun | undefined): boolean => run?.state === 'running' || run?.state === 'cancelling'
export const hasEnded = (run: UpdateRun): boolean => run.state === 'finished' || run.state === 'refused'

export function createRun(commandId: string, target: TerminalTarget, label: string): UpdateRun {
  const log = new OutputLog()
  // Package names come from the machine
  log.append(`\x1b[1m${label.replace(/[\x00-\x1f\x7f-\x9f]/g, '')}\x1b[0m\n\n`)
  return { commandId, target, label, state: 'running', exitCode: null, reason: null, errorCode: null, log }
}

/** The run after a message; the same object if nothing but the output has changed. */
export function receive(run: UpdateRun, message: RealtimeMessage): UpdateRun {
  if (message.commandId !== run.commandId || hasEnded(run)) return run

  if (message.type === 'error') {
    const errorCode = typeof message.code === 'string' ? message.code : 'unknown'
    // Only the request to cancel was refused, the update goes on
    if (message.requestType === 'cancel_command') return { ...run, state: 'running', errorCode }
    return { ...run, state: 'refused', errorCode }
  }
  if (message.machineId !== run.target.id) return run

  if (message.type === 'command_output') {
    if (typeof message.output === 'string' && message.output) run.log.append(message.output)
    return run.state === 'unknown' ? { ...run, state: 'running' } : run
  }
  if (message.type === 'command_completed') {
    return {
      ...run,
      state: 'finished',
      exitCode: typeof message.exitCode === 'number' ? message.exitCode : null,
      reason: typeof message.reason === 'string' ? message.reason : null,
      errorCode: null,
    }
  }
  return run
}
