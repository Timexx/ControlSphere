import { prisma } from './prisma'
import type { UserRole } from './authorization'

/** Current role/active flag of a user, cached briefly. Relative imports only. */

export interface UserState {
  role: UserRole
  active: boolean
}

const TTL_MS = 30_000
const MAX_ENTRIES = 1000

const globalStore = globalThis as unknown as {
  __cs_user_state?: Map<string, { state: UserState | null; until: number }>
}
const cache = (globalStore.__cs_user_state ??= new Map())

export async function getUserState(userId: string): Promise<UserState | null> {
  const hit = cache.get(userId)
  if (hit && hit.until > Date.now()) return hit.state

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, active: true },
  })
  const role: UserRole = user?.role === 'admin' || user?.role === 'user' ? user.role : 'viewer'
  const state = user ? { role, active: user.active } : null
  if (cache.size >= MAX_ENTRIES) cache.clear()
  cache.set(userId, { state, until: Date.now() + TTL_MS })
  return state
}

/** Call after changing role or active flag, so the change applies at once. */
export function invalidateUserState(userId: string): void {
  cache.delete(userId)
}
