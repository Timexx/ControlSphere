import type { Execution, ExecutionStatus, Job, JobStatus } from './types'

/** The server stores no more than this per machine. */
export const MAX_OUTPUT = 1024 * 1024 + 100

export const isActive = (status: JobStatus | ExecutionStatus) => status === 'PENDING' || status === 'RUNNING'

export interface ExecutionUpdate {
  executionId: string
  status: ExecutionStatus
  exitCode?: number | null
  error?: string | null
}

export function applyUpdate(executions: Execution[], update: ExecutionUpdate): Execution[] {
  return executions.map((e) =>
    e.id === update.executionId
      ? { ...e, status: update.status, exitCode: update.exitCode ?? e.exitCode, error: update.error ?? e.error }
      : e,
  )
}

export function appendOutput(executions: Execution[], chunks: ReadonlyMap<string, string>): Execution[] {
  return executions.map((e) => {
    const chunk = chunks.get(e.id)
    if (!chunk) return e
    return { ...e, output: ((e.output ?? '') + chunk).slice(0, MAX_OUTPUT) }
  })
}

/**
 * A loaded snapshot can be older than what arrived over the socket. While a
 * machine is still working the longer output wins; afterwards the stored one.
 */
export function mergeLoaded(previous: Execution[], loaded: Execution[]): Execution[] {
  const known = new Map(previous.map((e) => [e.id, e]))
  return loaded.map((e) => {
    const old = known.get(e.id)
    if (!old || !isActive(e.status)) return e
    const output = (old.output?.length ?? 0) > (e.output?.length ?? 0) ? old.output : e.output
    return isActive(old.status) ? { ...e, output } : { ...old, output, machine: e.machine }
  })
}

export function countOf(executions: Execution[]) {
  const done = executions.filter((e) => !isActive(e.status)).length
  const succeeded = executions.filter((e) => e.status === 'SUCCESS').length
  return { total: executions.length, done, succeeded, unsuccessful: done - succeeded }
}

export function durationSeconds(job: Pick<Job, 'startedAt' | 'completedAt'>): number | null {
  if (!job.startedAt || !job.completedAt) return null
  const ms = Date.parse(job.completedAt) - Date.parse(job.startedAt)
  return Number.isFinite(ms) && ms >= 0 ? Math.round(ms / 1000) : null
}

/** The server writes these sentences into `error`; anything else is shown as it is. */
const ERRORS: Record<string, string> = {
  'Agent offline': 'offline',
  'Machine key missing': 'noKey',
  'Command is already running': 'duplicate',
  'Failed to dispatch command': 'dispatch',
  'Time limit reached': 'timeout',
  'No response from the agent within the time limit': 'noResponse',
  'Agent disconnected': 'disconnected',
  'Agent restarted while the command was running': 'agentRestarted',
  'Agent was stopped while the command was running': 'agentStopped',
  'Command could not be started': 'startFailed',
  'Agent rejected the signature': 'signature',
  'Clock of the machine differs too much from the server': 'clock',
  'Aborted by user': 'aborted',
  'Aborted by user. The command may still be running on the machine, its agent could not be told to stop it.': 'abortedUnsure',
  'Batch failure threshold exceeded': 'threshold',
  'Server was restarted': 'serverRestarted',
}

export function errorKey(error: string): { key: string; code?: string } | null {
  const exit = /^Command failed with exit code (-?\d+)$/.exec(error)
  if (exit) return { key: 'exitCode', code: exit[1] }
  return Object.prototype.hasOwnProperty.call(ERRORS, error) ? { key: ERRORS[error] } : null
}
