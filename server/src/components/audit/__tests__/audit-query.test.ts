import { describe, expect, it } from 'vitest'
import { apiQuery, localDay, NO_FILTERS, pageQuery, readFilters } from '../audit-query'

describe('audit query', () => {
  it('reads known values and drops the rest', () => {
    const params = new URLSearchParams('q=%20web%20&area=access&severity=nope&from=2026-02-30&to=2026-12-22')
    expect(readFilters(params)).toEqual({ q: 'web', area: 'access', severity: 'all', from: '', to: '2026-12-22' })
  })

  it('writes only what is set', () => {
    expect(pageQuery(NO_FILTERS)).toBe('')
    expect(pageQuery({ ...NO_FILTERS, area: 'admin', q: 'tim' })).toBe('q=tim&area=admin')
  })

  it('sends local day boundaries with an exclusive end', () => {
    const query = new URLSearchParams(apiQuery({ ...NO_FILTERS, from: '2026-12-31', to: '2026-12-31' }, 50, 'abc'))
    expect(query.get('from')).toBe(new Date(2026, 11, 31).toISOString())
    expect(query.get('to')).toBe(new Date(2027, 0, 1).toISOString())
    expect(query.get('limit')).toBe('50')
    expect(query.get('cursor')).toBe('abc')
  })

  it('rejects texts that are no date', () => {
    expect(localDay('2026-13-01')).toBeNull()
    expect(localDay('yesterday')).toBeNull()
  })
})
