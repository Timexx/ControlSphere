import { describe, expect, it } from 'vitest'
import { activeSection, isMigrated, visiblePages, type Role } from '../routes'
import { formatClock } from '../clock'

const sections = (role: Role | null) => visiblePages(role).map((p) => p.section)

describe('routes', () => {
  it('shows pages by role', () => {
    expect(sections(null)).toEqual(['overview', 'security'])
    expect(sections('viewer')).toEqual(['overview', 'security'])
    expect(sections('user')).toEqual(['overview', 'security', 'commands'])
    expect(sections('admin')).toEqual(['overview', 'security', 'commands', 'audit', 'system'])
  })

  it('marks sub pages', () => {
    expect(activeSection('/machine/abc')).toBe('overview')
    expect(activeSection('/security/abc')).toBe('security')
    expect(activeSection('/settings/users')).toBe('system')
    expect(activeSection('/securityx')).toBeNull()
  })

  it('knows the pages with the new design', () => {
    expect(isMigrated('/')).toBe(true)
    expect(isMigrated('/machine/abc')).toBe(true)
    expect(isMigrated('/security')).toBe(false)
  })
})

describe('formatClock', () => {
  it('formats seconds', () => {
    expect(formatClock(-3)).toBe('0:00')
    expect(formatClock(65)).toBe('1:05')
    expect(formatClock(3725)).toBe('1:02:05')
  })
})
