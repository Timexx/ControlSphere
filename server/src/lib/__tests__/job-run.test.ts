import { describe, it, expect } from 'vitest'
import {
  JobRun, normalizeStrategy, batchSizeFor, MAX_CONCURRENCY, DEFAULT_JOB_TIMEOUT_SECONDS,
  type ExecutionStatus, type NextStep,
} from '../job-run'

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i + 1}` }))

/** Runs a job to its end; `result` decides how each execution ends, oldest first. */
function drive(run: JobRun, result: (id: string) => 'SUCCESS' | 'FAILED' = () => 'SUCCESS') {
  const queue: string[] = []
  const steps: NextStep[] = []
  const started: string[] = []
  let maxRunning = 0
  for (let guard = 0; guard < 1000; guard++) {
    const step = run.next()
    if (step.type === 'start') {
      steps.push(step)
      queue.push(...step.ids)
      started.push(...step.ids)
      maxRunning = Math.max(maxRunning, run.running().length)
    } else if (step.type === 'nothing') {
      const id = queue.shift()
      if (!id) break
      run.settle(id, result(id))
    } else {
      steps.push(step)
      if (step.type === 'finished') break
    }
  }
  const finished = steps.filter((s) => s.type === 'finished')
  const pauses = steps.filter((s) => s.type === 'pause')
  return { steps, started, maxRunning, finished, pauses }
}

describe('JobRun', () => {
  it('never runs more than `concurrency` executions at once', () => {
    const run = new JobRun(list(7), 'parallel', normalizeStrategy({ concurrency: 3 }))
    const { started, maxRunning, finished } = drive(run)
    expect(maxRunning).toBe(3)
    expect(started).toHaveLength(7)
    expect(finished).toEqual([{ type: 'finished', status: 'SUCCESS' }])
  })

  it('rolling skips no group, even if a whole group fails at once', () => {
    const run = new JobRun(list(6), 'rolling', normalizeStrategy({ batchSize: 2 }))
    const { started, finished } = drive(run, (id) => (id === 'e3' || id === 'e4' ? 'FAILED' : 'SUCCESS'))
    expect(started).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6'])
    expect(finished).toEqual([{ type: 'finished', status: 'FAILED' }])
  })

  it('pauses exactly once between two groups', () => {
    const run = new JobRun(list(6), 'rolling', normalizeStrategy({ batchSize: 2, waitSeconds: 30 }))
    const { steps, pauses } = drive(run)
    expect(pauses).toEqual([{ type: 'pause', seconds: 30 }, { type: 'pause', seconds: 30 }])
    expect(steps.map((s) => s.type)).toEqual(['start', 'pause', 'start', 'pause', 'start', 'finished'])
  })

  it('skips the rest and ends ABORTED above the failure limit', () => {
    const run = new JobRun(list(6), 'rolling', normalizeStrategy({ batchSize: 2, stopOnFailurePercent: 40 }))
    const { steps, started, finished } = drive(run, () => 'FAILED')
    expect(started).toEqual(['e1', 'e2'])
    expect(steps).toContainEqual({ type: 'skip', ids: ['e3', 'e4', 'e5', 'e6'] })
    expect(finished).toEqual([{ type: 'finished', status: 'ABORTED' }])
    expect(run.statusOf('e6')).toBe('SKIPPED')
  })

  it('ends FAILED if everything failed', () => {
    const run = new JobRun(list(3), 'parallel', normalizeStrategy({}))
    expect(drive(run, () => 'FAILED').finished).toEqual([{ type: 'finished', status: 'FAILED' }])
  })

  it('counts a result only once', () => {
    const run = new JobRun(list(2), 'parallel', normalizeStrategy({}))
    run.next()
    expect(run.settle('e1', 'SUCCESS')).toBe(true)
    expect(run.settle('e1', 'FAILED')).toBe(false)
    expect(run.settle('unknown', 'SUCCESS')).toBe(false)
    expect(run.statusOf('e1')).toBe('SUCCESS')
  })

  it('says `finished` exactly once', () => {
    const run = new JobRun(list(1), 'parallel', normalizeStrategy({}))
    run.next()
    run.settle('e1', 'SUCCESS')
    expect(run.next()).toEqual({ type: 'finished', status: 'SUCCESS' })
    expect(run.next()).toEqual({ type: 'nothing' })
    expect(run.next()).toEqual({ type: 'nothing' })
  })

  it('an aborted job ends only after the running execution has answered', () => {
    const run = new JobRun(list(3), 'parallel', normalizeStrategy({ concurrency: 1 }))
    run.next()
    expect(run.abort()).toEqual(['e2', 'e3'])
    expect(run.next()).toEqual({ type: 'nothing' })
    run.settle('e1', 'SUCCESS')
    expect(run.next()).toEqual({ type: 'finished', status: 'ABORTED' })
  })

  it('continues from stored states', () => {
    const states: ExecutionStatus[] = ['SUCCESS', 'RUNNING', 'PENDING', 'PENDING']
    const run = new JobRun(
      states.map((status, i) => ({ id: `e${i + 1}`, status })),
      'rolling',
      normalizeStrategy({ batchSize: 2 })
    )
    expect(run.next()).toEqual({ type: 'nothing' })
    expect(run.running()).toEqual(['e2'])
    run.settle('e2', 'SUCCESS')
    expect(run.next()).toEqual({ type: 'start', ids: ['e3', 'e4'] })
  })
})

describe('normalizeStrategy', () => {
  it('has defaults', () => {
    expect(normalizeStrategy(null)).toEqual({
      concurrency: MAX_CONCURRENCY, batchSize: undefined, batchPercent: undefined,
      waitSeconds: 0, stopOnFailurePercent: undefined, timeoutSeconds: DEFAULT_JOB_TIMEOUT_SECONDS,
    })
  })

  it('keeps values within their limits', () => {
    expect(normalizeStrategy({
      concurrency: 999, batchSize: 2.7, batchPercent: 250, waitSeconds: 1e9,
      stopOnFailurePercent: 150, timeoutSeconds: 1e9,
    })).toEqual({
      concurrency: MAX_CONCURRENCY, batchSize: 2, batchPercent: 100, waitSeconds: 86400,
      stopOnFailurePercent: 100, timeoutSeconds: 21600,
    })
    expect(normalizeStrategy({ concurrency: -2, batchSize: -1, waitSeconds: -5, timeoutSeconds: -1 })).toMatchObject({
      concurrency: 1, batchSize: 1, waitSeconds: 0, timeoutSeconds: 1,
    })
  })
})

describe('batchSizeFor', () => {
  it.each([
    [10, {}, 1],
    [10, { batchSize: 4 }, 4],
    [3, { batchSize: 20 }, 3],
    [10, { batchPercent: 25 }, 2],
    [3, { batchPercent: 10 }, 1],
    [0, { batchSize: 5 }, 1],
  ])('total %i with %o gives %i', (total, raw, expected) => {
    expect(batchSizeFor(total, normalizeStrategy(raw))).toBe(expected)
  })
})
