import { describe, it, expect, vi, afterEach } from 'vitest'
import { DataRetention } from '../data-retention'

function setup(counts: number[]) {
  const executeRaw = vi.fn(async (_sql: TemplateStringsArray, ..._values: unknown[]) => counts.shift() ?? 0)
  return { executeRaw, retention: new DataRetention({ $executeRaw: executeRaw } as any, 0) }
}
const sql = (call: any[]) => call[0].join('?').replace(/\s+/g, ' ')

afterEach(() => vi.useRealTimers())

describe('DataRetention', () => {
  it('deletes in batches until nothing is left', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { retention, executeRaw } = setup([5000, 5000, 7, 3])
    expect(await retention.run()).toEqual({ events: 10007, scans: 3 })
    expect(executeRaw).toHaveBeenCalledTimes(4)
  })

  it('keeps open events, accepted settings and the last scan', async () => {
    const { retention, executeRaw } = setup([])
    const now = Date.parse('2026-12-22T00:00:00Z')
    await retention.run(now)
    const [events, scans] = executeRaw.mock.calls
    expect(sql(events)).toContain(`status = 'resolved'`)
    expect(sql(events)).toContain(`NOT (type = 'drift' AND "resolvedBy" IS DISTINCT FROM ?)`)
    expect(events.slice(1)).toEqual([new Date('2026-09-23T00:00:00Z'), 'system', 5000])
    expect(sql(scans)).toContain('n."createdAt" > s."createdAt"')
    expect(scans[1]).toEqual(new Date('2026-11-22T00:00:00Z'))
  })

  it('runs daily, not right after the start, and stops', async () => {
    vi.useFakeTimers()
    const { retention, executeRaw } = setup([])
    retention.start()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(executeRaw).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(executeRaw).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(24 * 3600_000)
    expect(executeRaw).toHaveBeenCalledTimes(4)
    retention.stop()
    await vi.advanceTimersByTimeAsync(48 * 3600_000)
    expect(executeRaw).toHaveBeenCalledTimes(4)
  })
})
