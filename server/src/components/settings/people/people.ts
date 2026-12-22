import type { UserRole } from '@/lib/authorization'

export interface Person {
  id: string
  username: string
  role: UserRole
  active: boolean
  lastLoginAt: string | null
  createdAt: string
  _count: { machineAccess: number }
}

export interface AssignableMachine {
  id: string
  hostname: string
  ip: string
  status: string
}

export const ROLES: UserRole[] = ['admin', 'user', 'viewer']

export const MIN_USERNAME = 2
export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 128

/** Yourself first, locked accounts last, otherwise by name. */
export function sortPeople(people: Person[], ownName: string): Person[] {
  const rank = (person: Person) => (person.username === ownName ? 0 : person.active ? 1 : 2)
  return [...people].sort((a, b) => rank(a) - rank(b) || a.username.localeCompare(b.username))
}

export function countPeople(people: Person[]) {
  return {
    active: people.filter((person) => person.active).length,
    locked: people.filter((person) => !person.active).length,
    admins: people.filter((person) => person.active && person.role === 'admin').length,
  }
}

/** The server refuses to demote, lock or delete your own account, and admins have no assignments. */
export function allowedActions(person: Person, ownName: string) {
  const self = person.username === ownName
  return {
    self,
    role: !self,
    lock: !self,
    remove: !self,
    machines: person.role !== 'admin',
  }
}

export type PasswordProblem = 'short' | 'long' | 'mismatch'

export function passwordProblem(password: string, repeated: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD) return 'short'
  if (password.length > MAX_PASSWORD) return 'long'
  if (password !== repeated) return 'mismatch'
  return null
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*'

export function suggestPassword(
  randomBytes: (length: number) => Uint8Array = (length) => crypto.getRandomValues(new Uint8Array(length)),
  length = 16,
): string {
  // Bytes above the last full round of the alphabet would favour its first letters
  const limit = 256 - (256 % ALPHABET.length)
  let password = ''
  while (password.length < length) {
    for (const byte of Array.from(randomBytes(length))) {
      if (byte < limit && password.length < length) password += ALPHABET[byte % ALPHABET.length]
    }
  }
  return password
}

export function filterMachines(machines: AssignableMachine[], search: string): AssignableMachine[] {
  const needle = search.trim().toLowerCase()
  return machines
    .filter((machine) => machine.hostname.toLowerCase().includes(needle) || machine.ip.toLowerCase().includes(needle))
    .sort((a, b) => a.hostname.localeCompare(b.hostname))
}

export function assignmentChanges(before: ReadonlySet<string>, after: ReadonlySet<string>) {
  return {
    added: Array.from(after).filter((id) => !before.has(id)).length,
    removed: Array.from(before).filter((id) => !after.has(id)).length,
  }
}
