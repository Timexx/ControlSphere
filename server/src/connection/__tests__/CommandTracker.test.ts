import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  CommandTracker, RESPONSE_MARGIN_MS, RECONNECT_GRACE_MS, CANCEL_LIMIT_MS, type TrackedCommand,
} from '../CommandTracker'

const web: TrackedCommand = { commandId: 'c1', machineId: 'm1', kind: 'web' }

describe('CommandTracker', () => {
  let tracker: CommandTracker
  let onLost: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    tracker = new CommandTracker()
    onLost = vi.fn()
    tracker.onLost = onLost
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  const reasons = () => onLost.mock.calls.map((c) => c[1])

  it('refuses an id that is in use', () => {
    expect(tracker.track(web)).toBe(true)
    expect(tracker.track({ ...web, machineId: 'm2' })).toBe(false)
    expect(tracker.get('c1')?.machineId).toBe('m1')
  })

  it('reports no_response once, after the limit plus the margin', () => {
    tracker.track(web, 10_000)
    vi.advanceTimersByTime(10_000 + RESPONSE_MARGIN_MS - 1)
    expect(onLost).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    vi.advanceTimersByTime(10 * RESPONSE_MARGIN_MS)
    expect(reasons()).toEqual(['no_response'])
    expect(tracker.get('c1')).toBeUndefined()
  })

  it('a finished command is never lost', () => {
    tracker.track(web, 10_000)
    tracker.agentLost('m1')
    expect(tracker.finish('c1')).toMatchObject(web)
    expect(tracker.finish('c1')).toBeUndefined()
    vi.advanceTimersByTime(10 * RESPONSE_MARGIN_MS)
    expect(onLost).not.toHaveBeenCalled()
  })

  it('reports agent_disconnected if the agent stays away', () => {
    tracker.track(web)
    tracker.agentLost('m1')
    vi.advanceTimersByTime(RECONNECT_GRACE_MS)
    expect(reasons()).toEqual(['agent_disconnected'])
  })

  it('keeps a command the agent still knows after a short absence', () => {
    tracker.track(web)
    tracker.agentLost('m1')
    vi.advanceTimersByTime(RECONNECT_GRACE_MS - 1)
    tracker.agentBack('m1', ['c1'])
    vi.advanceTimersByTime(10 * RECONNECT_GRACE_MS)
    expect(onLost).not.toHaveBeenCalled()
    expect(tracker.get('c1')).toBeDefined()
  })

  it('reports agent_restarted if the returning agent does not know the command', () => {
    tracker.track(web)
    tracker.agentLost('m1')
    tracker.agentBack('m1', [])
    expect(reasons()).toEqual(['agent_restarted'])
  })

  it('keeps the command if an older agent sends no list', () => {
    tracker.track(web)
    tracker.agentLost('m1')
    tracker.agentBack('m1')
    vi.advanceTimersByTime(10 * RECONNECT_GRACE_MS)
    expect(onLost).not.toHaveBeenCalled()
    expect(tracker.get('c1')).toBeDefined()
  })

  it('an agent update survives the agent leaving and returning', () => {
    tracker.track({ ...web, kind: 'update' })
    tracker.agentLost('m1')
    vi.advanceTimersByTime(10 * RECONNECT_GRACE_MS)
    tracker.agentBack('m1', [])
    expect(onLost).not.toHaveBeenCalled()
    expect(tracker.get('c1')).toBeDefined()
  })

  it('reports cancelled if the agent does not confirm a stop', () => {
    tracker.track(web, 3600_000)
    tracker.cancelling('c1')
    vi.advanceTimersByTime(CANCEL_LIMIT_MS - 1)
    expect(onLost).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(reasons()).toEqual(['cancelled'])
  })
})
