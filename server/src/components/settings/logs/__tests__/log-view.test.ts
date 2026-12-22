import { describe, expect, it } from 'vitest'
import { filterLines, splitLines, visibleText } from '../log-view'

describe('log view', () => {
  it('splits without a trailing empty line', () => {
    expect(splitLines('a\r\nb\n')).toEqual(['a', 'b'])
    expect(splitLines('')).toEqual([])
  })

  it('filters without regard to case', () => {
    expect(filterLines(['Error one', 'ok'], 'error')).toEqual(['Error one'])
    expect(filterLines(['a', 'b'], '')).toEqual(['a', 'b'])
  })

  it('shows the last lines and cuts very long ones', () => {
    expect(visibleText(['1', '2', '3'], 2)).toBe('2\n3')
    expect(visibleText(['x'.repeat(5000)])).toHaveLength(4002)
  })
})
