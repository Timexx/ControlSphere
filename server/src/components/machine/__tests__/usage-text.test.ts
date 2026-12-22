import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usageFact } from '../usage-text'
import { sparkPath } from '../spark'

const NOW = new Date('2026-03-10T12:00:00Z')

/** One point per hour, ending now. */
const series = (values: number[]) =>
  values.map((value, i) => ({
    timestamp: new Date(NOW.getTime() - (values.length - 1 - i) * 3_600_000).toISOString(),
    cpuUsage: value,
    ramUsage: value,
    diskUsage: value,
  }))

describe('usageFact', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })
  afterEach(() => vi.useRealTimers())

  it('says nothing without enough data', () => {
    expect(usageFact(series([1, 2]), 'cpuUsage')).toEqual({ kind: 'none' })
  })

  it('names the peak and its time', () => {
    const points = series([10, 70, 20, 15])
    expect(usageFact(points, 'cpuUsage')).toEqual({ kind: 'peak', value: 70, time: points[1].timestamp })
  })

  it('reports a rise only above 60 percent', () => {
    expect(usageFact(series([60, 61, 62, 63, 66, 68, 70, 72]), 'ramUsage').kind).toBe('rising')
    expect(usageFact(series([10, 11, 12, 13, 16, 18, 20, 22]), 'ramUsage').kind).toBe('peak')
  })

  it('warns about an almost full disk', () => {
    expect(usageFact(series([86, 86, 86]), 'diskUsage')).toEqual({ kind: 'full', value: 86 })
  })

  it('forecasts a steadily filling disk, but not from a few hours', () => {
    const days = Array.from({ length: 72 }, (_, i) => 50 + i * 0.2)
    expect(usageFact(series(days), 'diskUsage').kind).toBe('forecast')
    expect(usageFact(series(days.slice(0, 8)), 'diskUsage').kind).not.toBe('forecast')
  })
})

describe('sparkPath', () => {
  it('needs two points and stays inside the box', () => {
    expect(sparkPath([{ time: 0, value: 5 }], 100)).toBe('')
    expect(sparkPath([{ time: 0, value: 0 }, { time: 10, value: 500 }], 100)).toBe('M0.0 60.0C150.0 60.0 150.0 6.0 300.0 6.0')
  })
})
