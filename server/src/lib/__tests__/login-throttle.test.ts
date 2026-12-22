import { describe, it, expect, beforeEach } from 'vitest'
import { beginAttempt, recordSuccess, resetThrottle } from '../login-throttle'

const T0 = 1_000_000_000

/** Number of attempts that get through out of `count` made at the same moment. */
function allowedOf(count: number, ip: string, account: string, now = T0): number {
  let allowed = 0
  for (let i = 0; i < count; i++) if (beginAttempt(ip, account, now).allowed) allowed++
  return allowed
}

beforeEach(() => resetThrottle())

describe('login-throttle', () => {
  it('allows 5 attempts, then blocks with growing waits', () => {
    expect(allowedOf(5, 'ip1', 'alice')).toBe(5)

    let now = T0
    for (const wait of [30, 60, 120]) {
      expect(beginAttempt('ip1', 'alice', now)).toEqual({ allowed: false, retryAfterSeconds: wait })
      now += wait * 1000
      expect(beginAttempt('ip1', 'alice', now).allowed).toBe(true)
    }
  })

  it('never waits longer than 15 minutes', () => {
    let now = T0
    const waits: number[] = []
    for (let i = 0; i < 30; i++) {
      const result = beginAttempt('ip1', 'alice', now)
      if (!result.allowed) {
        waits.push(result.retryAfterSeconds)
        now += result.retryAfterSeconds * 1000
      }
    }
    expect(Math.max(...waits)).toBe(15 * 60)
    expect(waits[waits.length - 1]).toBe(15 * 60)
  })

  it('starts over after a success', () => {
    expect(allowedOf(5, 'ip1', 'alice')).toBe(5)
    recordSuccess('ip1', 'alice')
    expect(allowedOf(6, 'ip1', 'alice')).toBe(5)
  })

  it('does not let parallel attempts slip through', () => {
    // no result is reported in between, as with requests still checking the password
    expect(allowedOf(20, 'ip1', 'alice')).toBe(5)
  })

  it('locks an account guessed from many addresses, except for a known address', () => {
    beginAttempt('home', 'alice', T0)
    recordSuccess('home', 'alice')
    for (let i = 0; i < 25; i++) expect(beginAttempt(`bot-${i}`, 'alice', T0).allowed).toBe(true)

    expect(beginAttempt('bot-new', 'alice', T0).allowed).toBe(false)
    expect(beginAttempt('home', 'alice', T0).allowed).toBe(true)
  })
})
