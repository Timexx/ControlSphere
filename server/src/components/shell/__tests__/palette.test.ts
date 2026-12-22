import { describe, expect, it } from 'vitest'
import { filterEntries } from '../palette'

const entries = [
  { title: 'db-01', subtitle: '10.0.0.5' },
  { title: 'Terminal on web-01', subtitle: 'Action' },
  { title: 'backup', subtitle: 'web mirror' },
  { title: 'web-01', subtitle: '10.0.0.7' },
]
const titles = (query: string, limit?: number) => filterEntries(entries, query, limit).map((e) => e.title)

describe('filterEntries', () => {
  it('ignores case', () => {
    expect(titles('DB')).toEqual(['db-01'])
  })

  it('needs every typed word', () => {
    expect(titles('term web')).toEqual(['Terminal on web-01'])
    expect(titles('term db')).toEqual([])
  })

  it('puts name matches before subtitle matches', () => {
    expect(titles('web')).toEqual(['Terminal on web-01', 'web-01', 'backup'])
  })

  it('returns everything for an empty query, up to the limit', () => {
    expect(titles('  ')).toHaveLength(4)
    expect(titles('', 2)).toEqual(['db-01', 'Terminal on web-01'])
  })

  it('returns at most 8 by default', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ title: `m${i}`, subtitle: '' }))
    expect(filterEntries(many, 'm')).toHaveLength(8)
  })
})
