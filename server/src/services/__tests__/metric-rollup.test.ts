import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MetricRollup } from '../metric-rollup'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = Date.parse('2026-12-22T10:07:30Z')
const sql = (call: any[]) => call[0].join('?').replace(/\s+/g, ' ')

/** `last`: newest finished bucket per resolution, `first`: oldest reading. */
function setup(last: Record<number, string>, first: string | null = null) {
  const toRow = (time?: string | null) => [{ ms: time ? Date.parse(time) : null }]
  const queryRaw = vi.fn(async (strings: TemplateStringsArray, minutes?: number) =>
    strings.join('').includes('"MetricRollup"') ? toRow(last[minutes!]) : toRow(first))
  const executeRaw = vi.fn(async (_sql: TemplateStringsArray, ..._values: unknown[]) => 1)
  const machine = { findMany: vi.fn(async () => [{ id: 'm1' }]) }
  const rollup = new MetricRollup({ $queryRaw: queryRaw, $executeRaw: executeRaw, machine } as any, 0)
  const windows = (minutes: number) => executeRaw.mock.calls
    .filter((call) => sql(call).includes('INSERT') && call[1] === minutes)
    .map((call) => call.slice(3).map((date) => (date as Date).toISOString().slice(0, 16)))
  const deletes = () => executeRaw.mock.calls.filter((call) => sql(call).includes('DELETE FROM "MetricRollup"')).map((call) => call.slice(1))
  const readings = () => executeRaw.mock.calls.filter((call) => sql(call).includes('DELETE FROM "Metric" ')).map((call) => call.slice(1))
  return { rollup, executeRaw, windows, deletes, readings }
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => vi.useRealTimers())

describe('MetricRollup', () => {
  it('continues after the last bucket and leaves the current one open', async () => {
    const { rollup, windows } = setup({ 5: '2026-12-22T09:55:00Z', 60: '2026-12-22T08:00:00Z', 1440: '2026-12-20T00:00:00Z' })
    await rollup.run(NOW)
    expect(windows(5)).toEqual([['2026-12-22T10:00', '2026-12-22T10:05']])
    expect(windows(60)).toEqual([['2026-12-22T09:00', '2026-12-22T10:00']])
    expect(windows(1440)).toEqual([['2026-12-21T00:00', '2026-12-22T00:00']])
  })

  it('waits a minute before it closes a bucket', async () => {
    const { rollup, windows } = setup({ 5: '2026-12-22T09:55:00Z', 60: '2026-12-22T09:00:00Z', 1440: '2026-12-21T00:00:00Z' })
    await rollup.run(Date.parse('2026-12-22T10:05:30Z'))
    expect(windows(5)).toEqual([])
  })

  it('works through the history day by day, only as far back as it is kept', async () => {
    const { rollup, windows } = setup({}, '2026-08-01T13:30:00Z')
    await rollup.run(NOW)
    expect(windows(1440)).toHaveLength(143)
    expect(windows(1440)[0]).toEqual(['2026-08-01T00:00', '2026-08-02T00:00'])
    expect(windows(60)[0]).toEqual(['2026-09-21T10:00', '2026-09-22T00:00'])
    expect(windows(5)[0]).toEqual(['2026-11-22T10:05', '2026-11-23T00:00'])
    expect(windows(5).at(-1)).toEqual(['2026-12-22T00:00', '2026-12-22T10:05'])
    // No gaps and no overlaps
    for (const minutes of [5, 60, 1440]) {
      const all = windows(minutes)
      all.slice(1).forEach((window, i) => expect(window[0]).toBe(all[i][1]))
    }
  })

  it('does nothing without readings', async () => {
    const { rollup, windows } = setup({})
    await rollup.run(NOW)
    expect([5, 60, 1440].flatMap(windows)).toEqual([])
  })

  it('drops old fine values and keeps daily ones', async () => {
    const { rollup, deletes } = setup({ 5: '2026-12-22T10:00:00Z', 60: '2026-12-22T09:00:00Z', 1440: '2026-12-21T00:00:00Z' })
    await rollup.run(NOW)
    expect(deletes()).toEqual([[5, new Date(NOW - 30 * DAY)], [60, new Date(NOW - 92 * DAY)]])
  })

  it('drops readings after a week in batches', async () => {
    const { rollup, executeRaw, readings } = setup({ 5: '2026-12-22T10:00:00Z', 60: '2026-12-22T09:00:00Z', 1440: '2026-12-21T00:00:00Z' })
    executeRaw.mockResolvedValueOnce(1).mockResolvedValueOnce(1).mockResolvedValueOnce(5000).mockResolvedValueOnce(12)
    await rollup.run(NOW)
    expect(readings()).toHaveLength(2)
    expect(readings()[0]).toEqual(['m1', new Date(NOW - 7 * DAY), 'm1', 5000])
  })

  it.each([['an error', false], ['a stop', true]])('never drops readings after %s', async (_name, stop) => {
    const { rollup, executeRaw, readings } = setup({ 1440: '2026-12-20T00:00:00Z' }, '2026-12-22T09:00:00Z')
    executeRaw.mockImplementation(async (strings) => {
      if (!strings.join('').includes('INSERT')) return 0
      if (!stop) throw new Error('down')
      rollup.stop()
      return 1
    })
    await rollup.run(NOW).catch(() => {})
    expect(readings()).toEqual([])
  })

  it('never runs twice at the same time and stops between two days', async () => {
    const { rollup, executeRaw } = setup({}, '2026-08-01T00:00:00Z')
    executeRaw.mockImplementationOnce(async () => {
      await rollup.run(NOW)
      expect(executeRaw).toHaveBeenCalledTimes(1)
      rollup.stop()
      return 1
    })
    await rollup.run(NOW)
    expect(executeRaw).toHaveBeenCalledTimes(1)
  })

  it('tries again after an error', async () => {
    const { rollup, executeRaw } = setup({ 5: '2026-12-22T09:55:00Z' })
    executeRaw.mockRejectedValueOnce(new Error('down'))
    await expect(rollup.run(NOW)).rejects.toThrow('down')
    await rollup.run(NOW)
    expect(executeRaw.mock.calls.length).toBeGreaterThan(1)
  })
})
