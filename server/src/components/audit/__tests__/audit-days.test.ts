import { describe, expect, it } from 'vitest'
import { groupByDay, relativeDay } from '../audit-days'

const at = (day: number, hour: number) => ({ createdAt: new Date(2026, 11, day, hour).toISOString() })

describe('audit days', () => {
  it('groups by local day and keeps the order', () => {
    const days = groupByDay([at(22, 10), at(22, 0), at(21, 23)])
    expect(days.map((d) => [d.key, d.entries.length])).toEqual([['2026-12-22', 2], ['2026-12-21', 1]])
  })

  it('names today and yesterday', () => {
    const now = new Date(2026, 0, 1, 12)
    expect(relativeDay(new Date(2026, 0, 1, 1), now)).toBe('today')
    expect(relativeDay(new Date(2025, 11, 31, 23), now)).toBe('yesterday')
    expect(relativeDay(new Date(2025, 11, 30), now)).toBeNull()
  })
})
