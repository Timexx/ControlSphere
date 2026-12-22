import { describe, expect, it } from 'vitest'
import { curve, heights, morph, peakToday, reference, smooth } from '../pulse-scale'

describe('smooth', () => {
  it('keeps constants and gaps', () => {
    const out = smooth([10, 10, null, 10])
    expect(out[2]).toBeNull()
    expect(out[0]).toBeCloseTo(10)
    expect(out[3]).toBeCloseTo(10)
  })
})

describe('reference', () => {
  it('has a floor per measure', () => {
    expect(reference('cpu', [1, 2])).toBe(13)
    expect(reference('cpu', [100])).toBeCloseTo(105)
    expect(reference('ram', [10])).toBe(40)
    expect(reference('ram', [80])).toBe(80)
    expect(reference('disk', [5])).toBe(100)
  })
})

describe('heights', () => {
  it('scales disk absolutely', () => {
    const out = heights('disk', [50, null])
    expect(out.heights).toEqual([0.5, null])
    expect(out.warm).toBeCloseTo(0.88)
  })
})

describe('morph', () => {
  it('interpolates and follows the target gaps', () => {
    expect(morph([0, 1, null], [1, null, 1], 0.5)).toEqual([0.5, null, 0.5])
  })
})

describe('curve', () => {
  it('splits at gaps', () => {
    const c = curve([1, 1, null, null, 1, 1], 50, 10, 10)
    expect(c.line.match(/M/g)).toHaveLength(2)
    expect(c.gaps).toBe('M10.0 10H40.0')
  })

  it('is one gap without values', () => {
    expect(curve([null, null], 50, 10, 10)).toEqual({ line: '', area: '', gaps: 'M0.0 10H50.0' })
  })
})

describe('peakToday', () => {
  it('ignores values before midnight', () => {
    const now = new Date(2026, 0, 2, 12)
    const start = new Date(2026, 0, 1, 23).toISOString()
    expect(peakToday([90, 20, 30], start, 60, now)).toEqual({ value: 30, time: new Date(2026, 0, 2, 1) })
    expect(peakToday([null], start, 60, now)).toBeNull()
  })
})
