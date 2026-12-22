import { describe, expect, it } from 'vitest'
import { nextProgress, parseStarted, situationOf, STARTED, UPDATE_LIMIT_MS, type UpdateCheck } from '../update-progress'

const check = (extra: Partial<UpdateCheck> = {}): UpdateCheck => ({
  available: false, currentVersion: '1', currentSha: 'aaa', latestSha: 'aaa', aheadBy: 0, commits: [],
  checkedAt: '2026-12-22T10:00:00Z', lastLogPath: null, dismissed: false, ...extra,
})

describe('nextProgress', () => {
  it('follows the phases of the script', () => {
    const building = nextProgress(STARTED, check({ updateStatus: { phase: 'building_agents' } }), 'aaa')
    expect(building).toEqual({ state: 'running', step: 'build', reachable: true })
    expect(nextProgress(building, check({ updateStatus: { phase: 'health_check' } }), 'aaa')).toMatchObject({ step: 'restart' })
  })

  it('keeps the step while the server is stopped', () => {
    const stopped = nextProgress({ state: 'running', step: 'build', reachable: true }, null, 'aaa')
    expect(stopped).toEqual({ state: 'running', step: 'build', reachable: false })
    expect(nextProgress(stopped, null, 'aaa')).toBe(stopped)
  })

  it('ends with the status file or with a new version', () => {
    expect(nextProgress(STARTED, check({ updateStatus: { phase: 'completed' } }), 'aaa')).toEqual({ state: 'done' })
    expect(nextProgress(STARTED, check({ currentSha: 'bbb' }), 'aaa')).toEqual({ state: 'done' })
    const failed = nextProgress(STARTED, check({ updateStatus: { phase: 'failed', code: 'build_failed', message: 'npm' } }), 'aaa')
    expect(failed).toEqual({ state: 'failed', code: 'build_failed', detail: 'npm' })
    expect(nextProgress(failed, check({ currentSha: 'bbb' }), 'aaa')).toBe(failed)
  })
})

describe('parseStarted', () => {
  it('only knows a recent update', () => {
    expect(parseStarted('{"sha":"a","at":100}', 200)).toEqual({ sha: 'a', at: 100 })
    expect(parseStarted('{"sha":"a","at":100}', 101 + UPDATE_LIMIT_MS)).toBeNull()
    expect(parseStarted('{"at":300}', 200)).toBeNull()
    expect(parseStarted('nonsense', 200)).toBeNull()
    expect(parseStarted(null, 200)).toBeNull()
  })
})

describe('situationOf', () => {
  it('never calls an unknown state current', () => {
    expect(situationOf(check())).toBe('current')
    expect(situationOf(check({ failed: true }))).toBe('failed')
    expect(situationOf(check({ currentSha: 'dev' }))).toBe('unknown')
    expect(situationOf(check({ available: true }))).toBe('available')
    expect(situationOf(check({ available: true, unpublished: true }))).toBe('unpublished')
  })
})
