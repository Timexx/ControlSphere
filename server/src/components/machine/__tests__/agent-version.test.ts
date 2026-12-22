import { describe, expect, it } from 'vitest'
import { isAgentOutdated } from '../agent-version'

describe('isAgentOutdated', () => {
  it('compares numbers, not text', () => {
    expect(isAgentOutdated('1.9.0', '1.10.0')).toBe(true)
    expect(isAgentOutdated('1.10.0', '1.9.0')).toBe(false)
    expect(isAgentOutdated('v2.0', '2.0.0')).toBe(false)
  })

  it('treats unordered builds as outdated when they differ', () => {
    expect(isAgentOutdated('abc123', 'def456')).toBe(true)
    expect(isAgentOutdated('abc123', 'abc123')).toBe(false)
  })

  it('knows nothing without both versions', () => {
    expect(isAgentOutdated(null, '1.0.0')).toBe(false)
    expect(isAgentOutdated('1.0.0', null)).toBe(false)
  })
})
