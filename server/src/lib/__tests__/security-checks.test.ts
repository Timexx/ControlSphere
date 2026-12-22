import { describe, it, expect } from 'vitest'
import { listChecks, readChecks, securityStatus } from '../security-checks'

const now = Date.parse('2026-12-22T12:00:00Z')
const ago = (hours: number) => new Date(now - hours * 3600_000).toISOString()
const status = (checks: ReturnType<typeof listChecks>, id: string) => checks.find((c) => c.id === id)?.status

describe('listChecks', () => {
  it('names all checks, even those nobody has reported', () => {
    expect(listChecks({}).map((c) => [c.id, c.status])).toEqual(
      ['packages', 'integrity', 'config', 'logins', 'vulnerabilities'].map((id) => [id, 'unknown']))
    expect(listChecks({ securityChecks: '{broken' })[0].status).toBe('unknown')
  })

  it('does not trust old results', () => {
    const checks = listChecks({
      securityChecks: JSON.stringify({ packages: { status: 'ok', at: ago(1) }, logins: { status: 'ok', at: ago(4) }, config: { status: 'error', at: ago(9) } }),
      vulnCheck: JSON.stringify({ status: 'ok', at: ago(30) }),
    }, now)
    expect(['packages', 'logins', 'config', 'vulnerabilities'].map((id) => status(checks, id))).toEqual(['ok', 'stale', 'error', 'ok'])
  })

  it('explains why there is no vulnerability check', () => {
    const check = (value: object) => listChecks({ vulnCheck: JSON.stringify({ at: ago(1), ...value }) }, now)[4]
    expect(check({ status: 'unavailable', reason: 'unsupported_system' })).toMatchObject({ status: 'unavailable', detail: 'unsupported_system' })
    expect(check({ status: 'ok', uncovered: ['linux'] })).toMatchObject({ status: 'ok', detail: 'kernel_not_covered' })
  })
})

describe('readChecks', () => {
  it('accepts only what it knows', () => {
    const checks = readChecks({ packages: { status: 'ok', detail: 'x'.repeat(999) }, logins: { status: 'great' }, other: { status: 'ok' }, vulnerabilities: { status: 'ok' } })
    expect(Object.keys(checks!)).toEqual(['packages'])
    expect(checks!.packages.detail).toHaveLength(300)
    expect(readChecks(undefined)).toBeNull()
  })
})

describe('securityStatus', () => {
  const fine = [{ id: 'logins', status: 'ok', detail: null, at: null }] as any
  const blind = [{ id: 'logins', status: 'error', detail: null, at: null }] as any
  const none = { critical: 0, high: 0 }

  it.each([
    [{ highest: null }, none, fine, 'good'],
    [{ highest: null }, none, blind, 'unknown'],
    [{ highest: 'medium' }, none, fine, 'warn'],
    [{ highest: null }, { critical: 0, high: 3 }, fine, 'warn'],
    [{ highest: null }, { critical: 1, high: 0 }, blind, 'critical'],
    [{ highest: 'high' }, none, fine, 'critical'],
  ])('%j %j', (events, vulnerabilities, checks, expected) => {
    expect(securityStatus(events, vulnerabilities, checks)).toBe(expected)
  })
})
