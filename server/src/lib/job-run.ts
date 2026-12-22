/**
 * Progress of one job, without database or network.
 *
 * `next()` says what to do now, `settle()` records a result. Each execution
 * counts exactly once, and the job ends exactly once.
 */

export type ExecutionStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'SKIPPED' | 'ABORTED'
export type JobResult = 'SUCCESS' | 'FAILED' | 'ABORTED'

export interface JobStrategy {
  concurrency: number
  batchSize?: number
  batchPercent?: number
  waitSeconds: number
  stopOnFailurePercent?: number
  timeoutSeconds: number
}

export type NextStep =
  | { type: 'start'; ids: string[] }
  | { type: 'pause'; seconds: number }
  | { type: 'skip'; ids: string[] }
  | { type: 'finished'; status: JobResult }
  | { type: 'nothing' }

export const MAX_CONCURRENCY = 50
export const DEFAULT_JOB_TIMEOUT_SECONDS = 600
const MAX_JOB_TIMEOUT_SECONDS = 6 * 3600

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function normalizeStrategy(raw: Record<string, unknown> | null | undefined): JobStrategy {
  const num = (key: string) => Number(raw?.[key]) || 0
  return {
    concurrency: clamp(num('concurrency') || MAX_CONCURRENCY, 1, MAX_CONCURRENCY),
    batchSize: num('batchSize') ? Math.max(1, Math.floor(num('batchSize'))) : undefined,
    batchPercent: num('batchPercent') ? clamp(num('batchPercent'), 1, 100) : undefined,
    waitSeconds: clamp(num('waitSeconds'), 0, 24 * 3600),
    stopOnFailurePercent: num('stopOnFailurePercent') ? clamp(num('stopOnFailurePercent'), 1, 100) : undefined,
    timeoutSeconds: clamp(Math.floor(num('timeoutSeconds')) || DEFAULT_JOB_TIMEOUT_SECONDS, 1, MAX_JOB_TIMEOUT_SECONDS),
  }
}

export function batchSizeFor(total: number, strategy: JobStrategy): number {
  const size = strategy.batchSize ?? (strategy.batchPercent ? Math.floor((total * strategy.batchPercent) / 100) : 1)
  return clamp(size, 1, Math.max(1, total))
}

const isFinal = (status: ExecutionStatus) => status !== 'PENDING' && status !== 'RUNNING'

export class JobRun {
  private readonly status = new Map<string, ExecutionStatus>()
  private readonly groups: string[][]
  private current = 0
  private aborted = false
  private ended = false

  constructor(
    executions: Array<{ id: string; status?: ExecutionStatus }>,
    mode: 'parallel' | 'rolling',
    private readonly strategy: JobStrategy
  ) {
    const ids = executions.map((e) => e.id)
    for (const e of executions) this.status.set(e.id, e.status ?? 'PENDING')
    const size = mode === 'rolling' ? batchSizeFor(ids.length, strategy) : ids.length || 1
    this.groups = []
    for (let i = 0; i < ids.length; i += size) this.groups.push(ids.slice(i, i + size))
  }

  get isAborted(): boolean {
    return this.aborted
  }

  statusOf(id: string): ExecutionStatus | undefined {
    return this.status.get(id)
  }

  running(): string[] {
    return this.withStatus('RUNNING')
  }

  private withStatus(status: ExecutionStatus): string[] {
    return Array.from(this.status).filter(([, s]) => s === status).map(([id]) => id)
  }

  /** Record a result. False if the execution already had one. */
  settle(id: string, status: Exclude<ExecutionStatus, 'PENDING' | 'RUNNING'>): boolean {
    const current = this.status.get(id)
    if (!current || isFinal(current)) return false
    this.status.set(id, status)
    return true
  }

  /** Start nothing more. Returns the executions that will not run. */
  abort(): string[] {
    this.aborted = true
    const pending = this.withStatus('PENDING')
    for (const id of pending) this.status.set(id, 'SKIPPED')
    return pending
  }

  /** Call again after every step and every result, until it says `nothing` or `finished`. */
  next(): NextStep {
    if (this.ended) return { type: 'nothing' }
    const running = this.running().length

    if (this.aborted) return running ? { type: 'nothing' } : this.finish('ABORTED')

    const group = this.groups[this.current] ?? []
    const pending = group.filter((id) => this.status.get(id) === 'PENDING')
    const ids = pending.slice(0, Math.max(0, this.strategy.concurrency - running))
    if (ids.length) {
      for (const id of ids) this.status.set(id, 'RUNNING')
      return { type: 'start', ids }
    }
    if (running || pending.length) return { type: 'nothing' }

    // The group is complete
    const isLast = this.current >= this.groups.length - 1
    if (isLast) {
      const ok = Array.from(this.status.values()).every((s) => s === 'SUCCESS')
      return this.finish(ok ? 'SUCCESS' : 'FAILED')
    }
    const failed = group.filter((id) => this.status.get(id) !== 'SUCCESS').length
    const limit = this.strategy.stopOnFailurePercent
    if (limit && (failed / group.length) * 100 > limit) return { type: 'skip', ids: this.abort() }
    this.current += 1
    return this.strategy.waitSeconds ? { type: 'pause', seconds: this.strategy.waitSeconds } : this.next()
  }

  private finish(status: JobResult): NextStep {
    this.ended = true
    return { type: 'finished', status }
  }
}
