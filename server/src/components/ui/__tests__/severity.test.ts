import { describe, expect, it } from 'vitest'
import { severitySegments } from '../severity'

describe('severitySegments', () => {
  it('scales each part to the longest bar', () => {
    expect(severitySegments(10, 20, 0, 100)).toEqual([
      { key: 'critical', width: 10 },
      { key: 'high', width: 20 },
    ])
  })

  it('keeps tiny parts visible', () => {
    expect(severitySegments(1, 0, 1, 10000)).toEqual([
      { key: 'critical', width: 0.6 },
      { key: 'rest', width: 0.4 },
    ])
  })

  it('never exceeds the full width and copes with a max of zero', () => {
    expect(severitySegments(5, 5, 0, 0)).toEqual([
      { key: 'critical', width: 50 },
      { key: 'high', width: 50 },
    ])
    expect(severitySegments(0, 0, 0, 0)).toEqual([])
  })
})
