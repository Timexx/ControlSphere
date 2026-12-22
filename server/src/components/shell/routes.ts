import type { UserRole } from '@/lib/authorization'

export type Role = UserRole

export type Section = 'overview' | 'security' | 'commands' | 'audit' | 'system'

export interface Page {
  section: Section
  href: string
}

/** Viewers, and everybody while the role is unknown, must not see actions that change something. */
export const mayChange = (role: Role | null): boolean => role === 'admin' || role === 'user'

const PAGES: Array<Page & { allows: (role: Role | null) => boolean }> = [
  { section: 'overview', href: '/', allows: () => true },
  { section: 'security', href: '/security', allows: () => true },
  { section: 'commands', href: '/bulk-management', allows: mayChange },
  { section: 'audit', href: '/audit-logs', allows: (role) => role === 'admin' },
  { section: 'system', href: '/settings', allows: (role) => role === 'admin' },
]

export const visiblePages = (role: Role | null): Page[] =>
  PAGES.filter((page) => page.allows(role)).map(({ section, href }) => ({ section, href }))

const isBelow = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`)

export function activeSection(pathname: string): Section | null {
  if (pathname === '/' || isBelow(pathname, '/machine')) return 'overview'
  return PAGES.find((page) => page.href !== '/' && isBelow(pathname, page.href))?.section ?? null
}

/** Pages with the new design; all others get a dark box so they stay readable. */
export const isMigrated = (pathname: string): boolean => pathname === '/' || pathname.startsWith('/machine/')
