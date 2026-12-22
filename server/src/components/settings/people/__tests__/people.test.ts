import { describe, expect, it } from 'vitest'
import { peopleError } from '../errors'
import {
  allowedActions, assignmentChanges, countPeople, filterMachines, passwordProblem, sortPeople, suggestPassword,
  type Person,
} from '../people'

const person = (username: string, extra: Partial<Person> = {}): Person => ({
  id: username, username, role: 'user', active: true, lastLoginAt: null, createdAt: '', _count: { machineAccess: 0 }, ...extra,
})

describe('people', () => {
  const list = [person('zoe'), person('bea', { active: false }), person('ada'), person('me', { role: 'admin' })]

  it('puts yourself first and locked accounts last', () => {
    expect(sortPeople(list, 'me').map((p) => p.username)).toEqual(['me', 'ada', 'zoe', 'bea'])
  })

  it('counts access', () => {
    expect(countPeople(list)).toEqual({ active: 3, locked: 1, admins: 1 })
  })

  it('keeps admins from locking themselves out', () => {
    expect(allowedActions(list[3], 'me')).toEqual({ self: true, role: false, lock: false, remove: false, machines: false })
    expect(allowedActions(list[0], 'me')).toEqual({ self: false, role: true, lock: true, remove: true, machines: true })
  })

  it('checks passwords like the server', () => {
    expect(passwordProblem('1234567', '1234567')).toBe('short')
    expect(passwordProblem('a'.repeat(129), 'a'.repeat(129))).toBe('long')
    expect(passwordProblem('12345678', '12345679')).toBe('mismatch')
    expect(passwordProblem('12345678', '12345678')).toBeNull()
  })

  it('suggests a password and skips biased bytes', () => {
    let calls = 0
    const bytes = (length: number) => new Uint8Array(length).fill(calls++ === 0 ? 255 : 0)
    expect(suggestPassword(bytes)).toBe('A'.repeat(16))
  })

  it('searches machines by name and address', () => {
    const machines = [
      { id: '1', hostname: 'web', ip: '10.0.0.2', status: 'online' },
      { id: '2', hostname: 'DB', ip: '10.0.0.3', status: 'offline' },
    ]
    expect(filterMachines(machines, ' db ').map((m) => m.id)).toEqual(['2'])
    expect(filterMachines(machines, '0.2').map((m) => m.id)).toEqual(['1'])
  })

  it('counts changed assignments', () => {
    expect(assignmentChanges(new Set(['a', 'b']), new Set(['b', 'c', 'd']))).toEqual({ added: 2, removed: 1 })
  })
})

describe('refusals of the server', () => {
  it('are recognised', () => {
    expect(peopleError(409, 'Username already exists')).toBe('nameTaken')
    expect(peopleError(400, 'Invalid machine IDs: x')).toBe('unknownMachines')
    expect(peopleError(403, 'Forbidden: Requires role admin, got user')).toBe('forbidden')
    expect(peopleError(500, 'Internal Server Error')).toBe('failed')
    expect(peopleError(null, null)).toBe('failed')
  })
})
