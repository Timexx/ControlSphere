import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** Minimal in-memory tables behind the Prisma calls the orchestrator makes. */
const db = vi.hoisted(() => {
  const jobs: any[] = []
  const executions: any[] = []
  /** Order of output and status writes. */
  const ops: string[] = []
  const stats = { active: 0, maxActive: 0, delayMs: 0, jobCloses: 0 }

  const matches = (row: any, where: any) =>
    Object.entries(where).every(([key, value]: [string, any]) =>
      value && typeof value === 'object' && 'in' in value ? value.in.includes(row[key]) : row[key] === value
    )
  const update = (rows: any[], where: any, data: any) => {
    const hits = rows.filter((row) => matches(row, where))
    for (const row of hits) Object.assign(row, data)
    return { count: hits.length }
  }
  const withExecutions = (job: any) => ({
    ...job,
    executions: executions.filter((e) => e.jobId === job.id).map((e) => ({ ...e })),
  })

  const prisma = {
    machine: {
      findMany: async ({ where }: any) => where.id.in.map((id: string) => ({ id, status: 'online', tags: [] })),
    },
    job: {
      create: async ({ data }: any) => {
        const { executions: nested, ...fields } = data
        const job = { id: `job${jobs.length + 1}`, updatedAt: new Date(), ...fields }
        jobs.push(job)
        for (const { machineId } of nested.create) {
          executions.push({
            id: `${job.id}-${machineId}`, jobId: job.id, machineId, status: 'PENDING',
            output: null, error: null, startedAt: null, updatedAt: new Date(),
          })
        }
        return withExecutions(job)
      },
      findMany: async ({ where }: any) => jobs.filter((j) => matches(j, where)).map(withExecutions),
      findUnique: async ({ where }: any) => jobs.find((j) => j.id === where.id) ?? null,
      update: async ({ where, data }: any) => update(jobs, where, data),
      updateMany: async ({ where, data }: any) => {
        const result = update(jobs, where, data)
        if (result.count && data.completedAt) stats.jobCloses += 1
        return result
      },
    },
    jobExecution: {
      groupBy: async ({ where }: any) => {
        const counts = new Map<string, number>()
        for (const e of executions) if (e.jobId === where.jobId) counts.set(e.status, (counts.get(e.status) ?? 0) + 1)
        return [...counts].map(([status, n]) => ({ status, _count: { _all: n } }))
      },
      updateMany: async ({ where, data }: any) => {
        if (data.completedAt) ops.push(`status:${data.status}`)
        return update(executions, where, data)
      },
    },
    // Tagged template: values are text, date, id
    $executeRaw: vi.fn(async (_sql: TemplateStringsArray, text: string, date: Date, id: string) => {
      stats.active += 1
      stats.maxActive = Math.max(stats.maxActive, stats.active)
      if (stats.delayMs) await new Promise((r) => setTimeout(r, stats.delayMs))
      const row = executions.find((e) => e.id === id)
      row.output = (row.output ?? '') + text
      row.updatedAt = date
      ops.push('output')
      stats.active -= 1
      return 1
    }),
  }

  const reset = () => {
    jobs.length = 0
    executions.length = 0
    ops.length = 0
    Object.assign(stats, { active: 0, maxActive: 0, delayMs: 0, jobCloses: 0 })
  }
  return { jobs, executions, ops, stats, prisma, reset }
})

vi.mock('../prisma', () => ({ prisma: db.prisma }))

import { JobOrchestrator, MAX_JOB_OUTPUT } from '../orchestrator'
import { realtimeEvents } from '../realtime-events'

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('JobOrchestrator', () => {
  let orchestrator: JobOrchestrator
  let dispatchers: {
    sendCommand: ReturnType<typeof vi.fn>
    cancelCommand: ReturnType<typeof vi.fn>
    adoptCommand: ReturnType<typeof vi.fn>
    isMachineOnline: ReturnType<typeof vi.fn>
    broadcast: ReturnType<typeof vi.fn>
  }

  beforeEach(() => {
    db.reset()
    db.prisma.$executeRaw.mockClear()
    dispatchers = {
      sendCommand: vi.fn().mockResolvedValue(null),
      cancelCommand: vi.fn().mockResolvedValue(null),
      adoptCommand: vi.fn(),
      isMachineOnline: vi.fn().mockReturnValue(true),
      broadcast: vi.fn(),
    }
    orchestrator = new JobOrchestrator()
    orchestrator.configure(dispatchers as any)
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  const row = (id: string) => db.executions.find((e) => e.id === id)
  const events = (type: string) => dispatchers.broadcast.mock.calls.map((c) => c[0]).filter((e) => e.type === type)

  /** Creates a job and waits until the first `sent` commands are out. */
  async function start(machineIds: string[], strategy: Record<string, unknown> = {}, sent = machineIds.length) {
    const job = await orchestrator.createJob({ command: 'uptime', machineIds, strategy })
    await vi.waitFor(() => expect(dispatchers.sendCommand).toHaveBeenCalledTimes(sent))
    return { jobId: job.id as string, ids: machineIds.map((m) => `${job.id}-${m}`) }
  }

  it('announces the end of a job once, without its command', async () => {
    const finished = vi.fn()
    realtimeEvents.on('job_finished', finished)
    const { jobId, ids: [a, b] } = await start(['m1', 'm2'])
    db.jobs[0].name = db.jobs[0].command.slice(0, 40)
    await orchestrator.handleFinished(a, 0)
    expect(finished).not.toHaveBeenCalled()
    await orchestrator.handleFinished(b, 1)
    await vi.waitFor(() => expect(finished).toHaveBeenCalledTimes(1))
    expect(finished.mock.calls[0][0]).toMatchObject({ jobId, status: 'FAILED', total: 2, succeeded: 1, failed: 1 })
    expect(finished.mock.calls[0][0].name).not.toContain('uptime')

    const second = await orchestrator.createJob({ name: 'Nightly', command: 'uptime', machineIds: ['m3'] })
    await vi.waitFor(() => expect(dispatchers.sendCommand).toHaveBeenCalledTimes(3))
    await orchestrator.abortJob(second.id)
    await orchestrator.handleFinished(`${second.id}-m3`, 130, 'cancelled')
    await pause(20)
    expect(finished).toHaveBeenCalledTimes(2)
    expect(finished.mock.calls[1][0]).toMatchObject({ name: 'Nightly', status: 'ABORTED' })
    realtimeEvents.removeListener('job_finished', finished)
  })

  it('stores output arriving in parallel completely, in order, one write at a time', async () => {
    const { ids: [id] } = await start(['m1'])
    db.stats.delayMs = 10
    for (const chunk of ['a', 'b', 'c']) orchestrator.handleOutput(id, chunk)
    await pause(5)
    for (const chunk of ['d', 'e']) orchestrator.handleOutput(id, chunk)
    await vi.waitFor(() => expect(row(id).output).toBe('abcde'))
    expect(db.stats.maxActive).toBe(1)
  })

  it('stores the output before the final status', async () => {
    const { ids: [id] } = await start(['m1'])
    db.stats.delayMs = 10
    orchestrator.handleOutput(id, 'first ')
    orchestrator.handleOutput(id, 'second')
    await orchestrator.handleFinished(id, 0)
    expect(db.ops).toEqual(['output', 'output', 'status:SUCCESS'])
    expect(row(id)).toMatchObject({ output: 'first second', status: 'SUCCESS', exitCode: 0, error: null })
  })

  it('cuts output at the limit and says so once', async () => {
    const { ids: [id] } = await start(['m1'])
    orchestrator.handleOutput(id, 'a'.repeat(MAX_JOB_OUTPUT - 5))
    orchestrator.handleOutput(id, 'b'.repeat(10))
    orchestrator.handleOutput(id, 'c'.repeat(10))
    await orchestrator.handleFinished(id, 0)

    const output: string = row(id).output
    expect(output.slice(MAX_JOB_OUTPUT - 5, MAX_JOB_OUTPUT)).toBe('bbbbb')
    expect(output.slice(MAX_JOB_OUTPUT)).toContain('abgeschnitten')
    expect(output.match(/abgeschnitten/g)).toHaveLength(1)
    expect(output).not.toContain('c'.repeat(10))
    expect(events('job_execution_output')).toHaveLength(2)
  })

  it('ignores unknown execution ids', async () => {
    orchestrator.handleOutput('nope', 'x')
    await orchestrator.handleFinished('nope', 0)
    expect(db.prisma.$executeRaw).not.toHaveBeenCalled()
    expect(db.ops).toEqual([])
    expect(dispatchers.broadcast).not.toHaveBeenCalled()
  })

  it('fails the job once if every machine is offline', async () => {
    dispatchers.isMachineOnline.mockReturnValue(false)
    await orchestrator.createJob({ command: 'uptime', machineIds: ['m1', 'm2'] })
    await vi.waitFor(() => {
      expect(db.jobs[0].status).toBe('FAILED')
      expect(db.executions.map((e) => e.status)).toEqual(['FAILED', 'FAILED'])
    })
    await pause(10)
    expect(db.executions.map((e) => e.error)).toEqual(['Agent offline', 'Agent offline'])
    expect(db.stats.jobCloses).toBe(1)
    expect(events('job_updated').filter((e) => e.status === 'FAILED')).toHaveLength(1)
    expect(dispatchers.sendCommand).not.toHaveBeenCalled()
  })

  it('stores why a command could not be sent as text', async () => {
    dispatchers.sendCommand.mockResolvedValue('machine_key_missing')
    await orchestrator.createJob({ command: 'uptime', machineIds: ['m1'] })
    await vi.waitFor(() => expect(db.executions[0]).toMatchObject({ status: 'FAILED', error: 'Machine key missing' }))
  })

  it('abort stops what runs, skips what waits and ends ABORTED', async () => {
    const { jobId, ids } = await start(['m1', 'm2', 'm3'], { concurrency: 1 }, 1)
    await orchestrator.abortJob(jobId)

    expect(dispatchers.cancelCommand.mock.calls).toEqual([['m1', ids[0]]])
    expect(row(ids[1])).toMatchObject({ status: 'SKIPPED', error: 'Aborted by user' })
    expect(row(ids[2])).toMatchObject({ status: 'SKIPPED', error: 'Aborted by user' })
    expect(row(ids[0]).status).toBe('RUNNING')

    await orchestrator.handleFinished(ids[0], -1, 'cancelled')
    expect(row(ids[0]).status).toBe('ABORTED')
    expect(db.jobs[0].status).toBe('ABORTED')
    expect(dispatchers.sendCommand).toHaveBeenCalledTimes(1)
  })

  it('ends an execution at once if the agent cannot be told to stop', async () => {
    dispatchers.cancelCommand.mockResolvedValue('agent_too_old')
    const { jobId, ids: [id] } = await start(['m1'])
    await orchestrator.abortJob(jobId)
    expect(row(id).status).toBe('ABORTED')
    expect(row(id).error).toContain('may still be running')
    await vi.waitFor(() => expect(db.jobs[0].status).toBe('ABORTED'))
  })

  it('ends completely when aborted during the pause between two groups', async () => {
    const job = await orchestrator.createJob({
      command: 'x', mode: 'rolling', machineIds: ['m1', 'm2'], strategy: { batchSize: 1, waitSeconds: 60 },
    })
    await vi.waitFor(() => expect(dispatchers.sendCommand).toHaveBeenCalledTimes(1))
    await orchestrator.handleFinished(`${job.id}-m1`, 0)
    await orchestrator.abortJob(job.id)
    await pause(5)
    expect(events('job_updated').filter((e) => e.status === 'ABORTED')).toHaveLength(1)
    expect(db.stats.jobCloses).toBe(1)
    expect((orchestrator as any).jobs.size).toBe(0)
    expect(dispatchers.sendCommand).toHaveBeenCalledTimes(1)
  })

  it('leaves a finished job as it is when aborted', async () => {
    const { jobId, ids: [id] } = await start(['m1'])
    await orchestrator.handleFinished(id, 0)
    await vi.waitFor(() => expect(events('job_updated').map((e) => e.status)).toContain('SUCCESS'))
    dispatchers.broadcast.mockClear()

    await orchestrator.abortJob(jobId)
    expect(db.jobs[0].status).toBe('SUCCESS')
    expect(row(id).status).toBe('SUCCESS')
    expect(events('job_updated')).toEqual([])
    expect(dispatchers.cancelCommand).not.toHaveBeenCalled()
  })

  function seed(ageMs: number) {
    const updatedAt = new Date(Date.now() - ageMs)
    db.jobs.push({
      id: 'old', command: 'uptime', mode: 'parallel', status: 'RUNNING',
      strategy: JSON.stringify({ timeoutSeconds: 100 }), updatedAt,
    })
    db.executions.push(
      {
        id: 'e1', jobId: 'old', machineId: 'm1', status: 'RUNNING', output: null,
        startedAt: new Date(Date.now() - ageMs - 40_000), updatedAt,
      },
      { id: 'e2', jobId: 'old', machineId: 'm2', status: 'PENDING', output: null, startedAt: null, updatedAt },
    )
  }

  it('resumes a recent job: adopts what runs, starts the rest after the delay', async () => {
    vi.useFakeTimers()
    seed(0)
    await expect(orchestrator.resumeJobs(1000)).resolves.toEqual({ resumed: 1, closed: 0 })
    expect(dispatchers.adoptCommand.mock.calls).toEqual([['m1', 'e1', 'uptime', 60]])

    await vi.advanceTimersByTimeAsync(999)
    expect(dispatchers.sendCommand).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(dispatchers.sendCommand.mock.calls).toEqual([['m2', 'e2', 'uptime', 100]])

    await orchestrator.handleFinished('e1', 0)
    await orchestrator.handleFinished('e2', 0)
    await vi.advanceTimersByTimeAsync(0)
    expect(db.jobs[0].status).toBe('SUCCESS')
  })

  it('closes an old job without starting anything', async () => {
    vi.useFakeTimers()
    seed(2 * 3600_000)
    await expect(orchestrator.resumeJobs(1000)).resolves.toEqual({ resumed: 0, closed: 1 })
    await vi.advanceTimersByTimeAsync(5000)
    expect(db.jobs[0].status).toBe('FAILED')
    expect(row('e1')).toMatchObject({ status: 'FAILED', error: 'Server was restarted' })
    expect(row('e2')).toMatchObject({ status: 'SKIPPED', error: 'Server was restarted' })
    expect(dispatchers.sendCommand).not.toHaveBeenCalled()
    expect(dispatchers.adoptCommand).not.toHaveBeenCalled()
  })
})
