/**
 * Job Orchestrator: runs one command on many machines, in parallel or in
 * groups. What happens next is decided by JobRun; this module talks to the
 * database, the agents and the browsers.
 *
 * API routes (Next bundle) and the custom server (ts-node) load separate
 * copies of this module, so the instance lives on globalThis. Relative
 * imports only.
 */
import type { Job, JobExecution, Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { realtimeEvents } from './realtime-events'
import { JobRun, normalizeStrategy, type ExecutionStatus, type JobStrategy } from './job-run'

/** Output beyond this is not stored. */
export const MAX_JOB_OUTPUT = 1024 * 1024
const OUTPUT_CUT_NOTE = '\n[Ausgabe nach 1 MB abgeschnitten]\n'
/** A job is continued after a server restart only if it was active this recently. */
const RESUME_WINDOW_MS = 60 * 60_000

export interface JobDispatchers {
  /** Returns why it could not be sent, or null. */
  sendCommand: (machineId: string, executionId: string, command: string, timeoutSeconds: number) => Promise<string | null>
  cancelCommand: (machineId: string, executionId: string) => Promise<string | null>
  /** Expect an answer to a command that was sent before the server restarted. */
  adoptCommand: (machineId: string, executionId: string, command: string, timeoutSeconds: number) => void
  isMachineOnline: (machineId: string) => boolean
  broadcast: (event: Record<string, unknown>) => void
}

export interface JobTargetSelection {
  targetType?: string
  groupId?: string | null
  machineIds?: string[]
  dynamicQuery?: any
}

export interface JobRequest extends JobTargetSelection {
  name?: string
  description?: string
  command: string
  mode?: string
  strategy?: Record<string, unknown>
  query?: any
  dryRun?: boolean
  createdByUserId?: string | null
  /** Throws if the user may not use one of the machines. */
  authorizeTargets?: (targets: { id: string }[]) => Promise<void>
}

interface ActiveExecution {
  id: string
  machineId: string
  jobId: string
  /** Output not written yet, and the write in progress. */
  waiting: string
  writing?: Promise<void>
  stored: number
}

interface ActiveJob {
  id: string
  command: string
  strategy: JobStrategy
  run: JobRun
  executions: Map<string, ActiveExecution>
  timer?: NodeJS.Timeout
}

const OPEN: ExecutionStatus[] = ['PENDING', 'RUNNING']

const REASONS: Record<string, string> = {
  agent_offline: 'Agent offline',
  machine_key_missing: 'Machine key missing',
  duplicate_command: 'Command is already running',
  dispatch_failed: 'Failed to dispatch command',
  timeout: 'Time limit reached',
  no_response: 'No response from the agent within the time limit',
  agent_disconnected: 'Agent disconnected',
  agent_restarted: 'Agent restarted while the command was running',
  agent_stopped: 'Agent was stopped while the command was running',
  start_failed: 'Command could not be started',
  signature: 'Agent rejected the signature',
  clock: 'Clock of the machine differs too much from the server',
  cancelled: 'Aborted by user',
}

const machineFields = { id: true, hostname: true, ip: true, osInfo: true, status: true, tags: true } satisfies Prisma.MachineSelect

type TargetMachine = Prisma.MachineGetPayload<{ select: typeof machineFields }>

export class JobOrchestrator {
  private dispatchers: JobDispatchers | null = null
  private readonly jobs = new Map<string, ActiveJob>()
  private readonly executions = new Map<string, ActiveExecution>()

  configure(dispatchers: JobDispatchers): void {
    this.dispatchers = dispatchers
  }

  // ── Targets ─────────────────────────────────────────────────────────

  async resolveTargets({ targetType, groupId, machineIds = [], dynamicQuery = null }: JobTargetSelection): Promise<TargetMachine[]> {
    if (targetType === 'group' && groupId) {
      const group = await prisma.group.findUnique({ where: { id: groupId }, include: { members: true } })
      if (!group) throw new Error('Group not found')
      if (group.type === 'dynamic') return this.applyDynamicQuery(dynamicQuery || group.query)
      machineIds = group.members.map((m) => m.machineId)
    } else if (targetType === 'dynamic') {
      return this.applyDynamicQuery(dynamicQuery)
    }
    if (!machineIds.length) return []
    return prisma.machine.findMany({ where: { id: { in: machineIds } }, select: machineFields })
  }

  /**
   * Query of dynamic groups:
   * { match: 'all' | 'any', conditions: [{ field, op: 'eq' | 'contains', value }] }
   * with field os | status | hostname | ip | role | tag:<key>.
   */
  async applyDynamicQuery(raw: any): Promise<TargetMachine[]> {
    const query = this.parseJsonMaybe(raw)
    if (!query || !Array.isArray(query.conditions)) return []
    const machines = await prisma.machine.findMany({ select: machineFields })
    const matches = (machine: TargetMachine) => (cond: any) => this.matchesCondition(machine, cond)
    return machines.filter((machine) =>
      query.match === 'any' ? query.conditions.some(matches(machine)) : query.conditions.every(matches(machine))
    )
  }

  private matchesCondition(machine: TargetMachine, cond: any): boolean {
    const field = String(cond?.field || '').toLowerCase()
    const value = String(cond?.value || '').toLowerCase()
    const tag = (key: string) => machine.tags.find((t) => t.key.toLowerCase() === key)?.value

    let candidate: string | null | undefined
    if (field === 'os') candidate = this.parseOs(machine.osInfo)
    else if (field === 'status' || field === 'hostname' || field === 'ip') candidate = machine[field]
    else if (field === 'role') candidate = tag('role')
    else if (field.startsWith('tag:')) candidate = tag(field.slice(4))
    else return false

    const actual = String(candidate || '').toLowerCase()
    return cond.op === 'contains' ? actual.includes(value) : actual === value
  }

  private parseOs(osInfo: string | null): string {
    const parsed = this.parseJsonMaybe(osInfo)
    const parts = [parsed?.distro, parsed?.version || parsed?.release].filter(Boolean)
    return (parts.length ? parts.join(' ') : String(osInfo || '')).toLowerCase()
  }

  // ── Creating and stopping jobs ──────────────────────────────────────

  async createJob(request: JobRequest): Promise<any> {
    if (!this.dispatchers) throw new Error('Orchestrator not ready - dispatchers missing')

    const targets = await this.resolveTargets(request)
    if (!targets.length && !request.dryRun) throw new Error('No target machines matched the selection')
    // Checked on the resolved list, so groups and dynamic queries are covered
    await request.authorizeTargets?.(targets)

    if (request.dryRun) {
      return {
        dryRun: true,
        total: targets.length,
        offline: targets.filter((m) => m.status !== 'online').length,
        targets,
      }
    }

    const strategy = normalizeStrategy(request.strategy)
    const targetType = request.targetType || 'adhoc'
    const query = targetType === 'dynamic' ? request.dynamicQuery || request.query || {} : null
    const job = await prisma.job.create({
      data: {
        name: request.name || request.command.slice(0, 40),
        description: request.description,
        command: request.command,
        mode: request.mode === 'rolling' ? 'rolling' : 'parallel',
        status: 'RUNNING',
        startedAt: new Date(),
        targetType,
        groupId: targetType === 'group' ? request.groupId : null,
        targetQuery: query && JSON.stringify(query),
        strategy: JSON.stringify(strategy),
        totalTargets: targets.length,
        createdByUserId: request.createdByUserId || null,
        executions: { create: targets.map((m) => ({ machineId: m.id })) },
      },
      include: { executions: true },
    })

    const active = this.activate(job)
    this.broadcast({ type: 'job_updated', jobId: job.id, status: 'RUNNING' })
    this.advance(active)
    return { ...job, strategy, targetQuery: query }
  }

  private activate(job: Job & { executions: JobExecution[] }): ActiveJob {
    const strategy = normalizeStrategy(this.parseJsonMaybe(job.strategy))
    const active: ActiveJob = {
      id: job.id,
      command: job.command,
      strategy,
      run: new JobRun(
        job.executions.map((e) => ({ id: e.id, status: e.status as ExecutionStatus })),
        job.mode === 'rolling' ? 'rolling' : 'parallel',
        strategy
      ),
      executions: new Map(),
    }
    for (const e of job.executions) {
      const execution = { id: e.id, machineId: e.machineId, jobId: job.id, waiting: '', stored: e.output?.length ?? 0 }
      active.executions.set(e.id, execution)
      if (OPEN.includes(e.status as ExecutionStatus)) this.executions.set(e.id, execution)
    }
    this.jobs.set(job.id, active)
    return active
  }

  /** Skips what has not started and stops what is running. */
  async abortJob(jobId: string, reason = REASONS.cancelled): Promise<void> {
    const active = this.jobs.get(jobId)
    const skipped = active?.run.abort()
    if (active) {
      clearTimeout(active.timer)
      active.timer = undefined
    }
    const now = new Date()
    await prisma.jobExecution.updateMany({
      where: active ? { id: { in: skipped } } : { jobId, status: { in: OPEN } },
      data: { status: 'SKIPPED', error: reason },
    })
    const { count } = await prisma.job.updateMany({
      where: { id: jobId, status: { in: ['PENDING', 'RUNNING'] } },
      data: { status: 'ABORTED', completedAt: now },
    })
    if (count) this.broadcast({ type: 'job_updated', jobId, status: 'ABORTED', reason })
    if (!active) {
      if (count) await this.announceEnd(jobId, 'ABORTED')
      return
    }

    await Promise.all(active.run.running().map(async (id) => {
      const execution = active.executions.get(id)!
      const refused = await this.dispatchers!.cancelCommand(execution.machineId, id).catch(() => 'dispatch_failed')
      if (refused) {
        await this.finishExecution(execution, 'ABORTED', null,
          'Aborted by user. The command may still be running on the machine, its agent could not be told to stop it.')
      }
    }))
    this.advance(active)
    if (count) await this.announceEnd(jobId, 'ABORTED')
  }

  /**
   * Continue jobs that were interrupted by a server restart. Call before
   * agents can connect; machines get `startDelayMs` to come back.
   */
  async resumeJobs(startDelayMs = 20_000): Promise<{ resumed: number; closed: number }> {
    const jobs = await prisma.job.findMany({
      where: { status: { in: ['PENDING', 'RUNNING'] } },
      include: { executions: true },
    })
    let resumed = 0
    for (const job of jobs) {
      const { timeoutSeconds } = normalizeStrategy(this.parseJsonMaybe(job.strategy))
      const lastActivity = Math.max(job.updatedAt.getTime(), ...job.executions.map((e) => e.updatedAt.getTime()))
      // Never start commands of a job that everybody has long forgotten
      if (Date.now() - lastActivity > Math.max(RESUME_WINDOW_MS, timeoutSeconds * 1000)) {
        const error = 'Server was restarted'
        await prisma.jobExecution.updateMany({ where: { jobId: job.id, status: 'RUNNING' }, data: { status: 'FAILED', error, completedAt: new Date() } })
        await prisma.jobExecution.updateMany({ where: { jobId: job.id, status: 'PENDING' }, data: { status: 'SKIPPED', error } })
        await prisma.job.update({ where: { id: job.id }, data: { status: 'FAILED', completedAt: new Date() } })
        continue
      }
      resumed += 1
      const active = this.activate(job)
      for (const e of job.executions) {
        if (e.status !== 'RUNNING') continue
        const elapsed = e.startedAt ? (Date.now() - e.startedAt.getTime()) / 1000 : 0
        this.dispatchers!.adoptCommand(e.machineId, e.id, job.command, Math.max(1, Math.ceil(timeoutSeconds - elapsed)))
      }
      active.timer = setTimeout(() => {
        active.timer = undefined
        this.advance(active)
      }, startDelayMs)
    }
    return { resumed, closed: jobs.length - resumed }
  }

  // ── Running ─────────────────────────────────────────────────────────

  private advance(active: ActiveJob): void {
    if (active.timer) return // pausing between two groups
    for (;;) {
      const step = active.run.next()
      switch (step.type) {
        case 'start':
          for (const id of step.ids) void this.dispatch(active, active.executions.get(id)!)
          break
        case 'pause':
          active.timer = setTimeout(() => {
            active.timer = undefined
            this.advance(active)
          }, step.seconds * 1000)
          return
        case 'skip':
          void this.guard(prisma.jobExecution.updateMany({
            where: { id: { in: step.ids } },
            data: { status: 'SKIPPED', error: 'Batch failure threshold exceeded' },
          }))
          break
        case 'finished':
          void this.finishJob(active, step.status)
          return
        case 'nothing':
          return
      }
    }
  }

  private async dispatch(active: ActiveJob, execution: ActiveExecution): Promise<void> {
    const { id, machineId } = execution
    let refused: string | null
    try {
      if (this.dispatchers!.isMachineOnline(machineId)) {
        await prisma.jobExecution.updateMany({ where: { id }, data: { status: 'RUNNING', startedAt: new Date() } })
        this.broadcast({ type: 'job_execution_updated', jobId: active.id, executionId: id, machineId, status: 'RUNNING' })
        if (active.run.isAborted) return await this.finishExecution(execution, 'ABORTED', null, REASONS.cancelled)
        refused = await this.dispatchers!.sendCommand(machineId, id, active.command, active.strategy.timeoutSeconds)
        // Aborted while it was being sent
        if (!refused && active.run.isAborted) await this.dispatchers!.cancelCommand(machineId, id)
      } else {
        refused = 'agent_offline'
      }
    } catch (error) {
      console.error('Job dispatch failed', { executionId: id, error: (error as Error).message })
      refused = 'dispatch_failed'
    }
    if (refused) await this.finishExecution(execution, 'FAILED', null, REASONS[refused] ?? refused)
  }

  /** Output of a running execution; ids of anything else are ignored. */
  handleOutput(executionId: string, text: string): void {
    const execution = this.executions.get(executionId)
    if (!execution || execution.stored >= MAX_JOB_OUTPUT) return
    if (execution.stored + text.length > MAX_JOB_OUTPUT) {
      text = text.slice(0, MAX_JOB_OUTPUT - execution.stored) + OUTPUT_CUT_NOTE
      execution.stored = MAX_JOB_OUTPUT
    } else {
      execution.stored += text.length
    }
    const { jobId, machineId } = execution
    this.broadcast({ type: 'job_execution_output', jobId, executionId, machineId, output: text })
    execution.waiting += text
    execution.writing ??= this.writeOutput(execution)
  }

  /** One write at a time; what arrives meanwhile goes into the next one. */
  private async writeOutput(execution: ActiveExecution): Promise<void> {
    while (execution.waiting) {
      const text = execution.waiting
      execution.waiting = ''
      await this.guard(prisma.$executeRaw`
        UPDATE "JobExecution" SET "output" = COALESCE("output", '') || ${text}, "updatedAt" = ${new Date()}
        WHERE "id" = ${execution.id}`)
    }
    execution.writing = undefined
  }

  /** The command has ended, or will never be answered (see `reason`). */
  async handleFinished(executionId: string, exitCode: number, reason?: string): Promise<void> {
    const execution = this.executions.get(executionId)
    if (!execution) return
    const status = reason === 'cancelled' ? 'ABORTED' : exitCode === 0 && !reason ? 'SUCCESS' : 'FAILED'
    const error = status === 'SUCCESS' ? null
      : reason ? REASONS[reason] ?? reason
      : `Command failed with exit code ${exitCode}`
    await this.finishExecution(execution, status, exitCode, error)
  }

  private async finishExecution(
    execution: ActiveExecution,
    status: 'SUCCESS' | 'FAILED' | 'ABORTED',
    exitCode: number | null,
    error: string | null
  ): Promise<void> {
    const active = this.jobs.get(execution.jobId)
    if (!active || !active.run.settle(execution.id, status)) return
    this.executions.delete(execution.id)
    await execution.writing
    await this.guard(prisma.jobExecution.updateMany({
      where: { id: execution.id },
      data: { status, exitCode, error, completedAt: new Date() },
    }))
    this.broadcast({
      type: 'job_execution_updated', jobId: active.id, executionId: execution.id, machineId: execution.machineId,
      status, exitCode, error,
    })
    this.advance(active)
  }

  private async finishJob(active: ActiveJob, status: 'SUCCESS' | 'FAILED' | 'ABORTED'): Promise<void> {
    this.jobs.delete(active.id)
    // An aborted job was already closed and reported by abortJob
    let open = 1
    await this.guard(prisma.job.updateMany({
      where: { id: active.id, status: { in: ['PENDING', 'RUNNING'] } },
      data: { status, completedAt: new Date() },
    }).then((result) => { open = result.count }))
    if (!open) return
    this.broadcast({ type: 'job_updated', jobId: active.id, status })
    await this.announceEnd(active.id, status)
  }

  /** For notifications. */
  private async announceEnd(jobId: string, status: 'SUCCESS' | 'FAILED' | 'ABORTED'): Promise<void> {
    await this.guard((async () => {
      const [job, results] = await Promise.all([
        prisma.job.findUnique({ where: { id: jobId }, select: { name: true, command: true, totalTargets: true } }),
        prisma.jobExecution.groupBy({ by: ['status'], where: { jobId }, _count: { _all: true } }),
      ])
      if (!job) return
      const countOf = (wanted: string) => results.find((row) => row.status === wanted)?._count._all ?? 0
      realtimeEvents.emit('job_finished', {
        jobId,
        // Jobs without a name are called like their command, which may hold secrets
        name: job.name === job.command.slice(0, 40) ? `#${jobId.slice(-6)}` : job.name,
        status,
        total: job.totalTargets,
        succeeded: countOf('SUCCESS'),
        failed: countOf('FAILED'),
      })
    })())
  }

  /** A failing database write must not stop the job. */
  private async guard(write: PromiseLike<unknown>): Promise<void> {
    try {
      await write
    } catch (error) {
      console.error('Job state could not be saved', { error: (error as Error).message.slice(0, 300) })
    }
  }

  private broadcast(event: Record<string, unknown>): void {
    this.dispatchers?.broadcast(event)
  }

  // ── Reading ─────────────────────────────────────────────────────────

  async getJob(jobId: string): Promise<any> {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        executions: {
          orderBy: { createdAt: 'asc' },
          include: { machine: { select: { id: true, hostname: true, ip: true, status: true } } },
        },
        group: true,
      },
    })
    return job && this.readable(job)
  }

  async listJobs(limit = 20, filterUserId: string | null = null): Promise<any[]> {
    const jobs = await prisma.job.findMany({
      where: filterUserId ? { createdByUserId: filterUserId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { _count: { select: { executions: true } } },
    })
    return jobs.map((job) => this.readable(job))
  }

  private readable<T extends Job>(job: T) {
    return { ...job, strategy: this.parseJsonMaybe(job.strategy) || {}, targetQuery: this.parseJsonMaybe(job.targetQuery) }
  }

  parseJsonMaybe(value: any): any {
    if (!value) return null
    if (typeof value !== 'string') return value
    try {
      return JSON.parse(value)
    } catch {
      return null
    }
  }
}

const store = globalThis as unknown as { __orchestrator_instance?: JobOrchestrator }

export const orchestrator: JobOrchestrator = (store.__orchestrator_instance ??= new JobOrchestrator())
