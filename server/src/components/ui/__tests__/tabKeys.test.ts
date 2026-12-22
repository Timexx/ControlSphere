import { describe, expect, it } from 'vitest'
import { tabForKey } from '../tabKeys'

describe('tabForKey', () => {
  it('wraps around with the arrow keys', () => {
    expect(tabForKey('ArrowRight', 2, 3)).toBe(0)
    expect(tabForKey('ArrowLeft', 0, 3)).toBe(2)
  })

  it('jumps with Home and End', () => {
    expect(tabForKey('Home', 2, 3)).toBe(0)
    expect(tabForKey('End', 0, 3)).toBe(2)
  })

  it('ignores other keys and an empty list', () => {
    expect(tabForKey('Enter', 0, 3)).toBeNull()
    expect(tabForKey('ArrowRight', 0, 0)).toBeNull()
  })
})
