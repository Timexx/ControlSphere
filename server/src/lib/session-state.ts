/**
 * In-memory state per login session: logout, extended expiry, step-up grants.
 *
 * API routes (Next bundle) and the custom server (ts-node) load separate
 * copies of this module, so the state lives on globalThis. It is lost on a
 * restart, which is safe: grants have to be confirmed again, and open
 * WebSockets are gone anyway. Relative imports only.
 */

export const STEP_UP_TTL_MS = 5 * 60_000
export const STEP_UP_REQUIRED = 'step_up_required'

interface SessionStateStore {
  /** `${userId}:${sid}` → valid until (ms) */
  grants: Map<string, number>
  /** sid → latest expiry (Unix seconds) after refreshes */
  expiries: Map<string, number>
  /** sid → keep until (ms) */
  revoked: Map<string, number>
}

const globalStore = globalThis as unknown as { __cs_session_state?: SessionStateStore }
const store: SessionStateStore = (globalStore.__cs_session_state ??= {
  grants: new Map(),
  expiries: new Map(),
  revoked: new Map(),
})

const MAX_SESSION_MS = 60 * 60_000

function prune(now: number): void {
  for (const [k, until] of store.grants) if (until <= now) store.grants.delete(k)
  for (const [k, exp] of store.expiries) if (exp * 1000 <= now) store.expiries.delete(k)
  for (const [k, until] of store.revoked) if (until <= now) store.revoked.delete(k)
}

/** Record that a cookie with this expiry was issued for the session. */
export function noteSessionIssued(sid: string, exp: number): void {
  prune(Date.now())
  store.expiries.set(sid, Math.max(exp, store.expiries.get(sid) ?? 0))
}

export function revokeSession(sid: string): void {
  store.revoked.set(sid, Date.now() + MAX_SESSION_MS)
  store.expiries.delete(sid)
  for (const key of store.grants.keys()) if (key.endsWith(`:${sid}`)) store.grants.delete(key)
}

export function isSessionRevoked(sid: string): boolean {
  return (store.revoked.get(sid) ?? 0) > Date.now()
}

/**
 * Whether a long-lived connection opened with a cookie valid until `exp` may
 * go on: not logged out, and either not expired or refreshed in the meantime.
 */
export function isSessionLive(sid: string, exp: number): boolean {
  if (isSessionRevoked(sid)) return false
  return Math.max(exp, store.expiries.get(sid) ?? 0) * 1000 > Date.now()
}

/** The user has just confirmed the password in this session. */
export function grantStepUp(userId: string, sid: string): number {
  const until = Date.now() + STEP_UP_TTL_MS
  prune(Date.now())
  store.grants.set(`${userId}:${sid}`, until)
  return until
}

export function hasStepUp(userId: string, sid: string | undefined): boolean {
  return stepUpRemainingMs(userId, sid) > 0
}

export function stepUpRemainingMs(userId: string, sid: string | undefined): number {
  if (!sid || isSessionRevoked(sid)) return 0
  return Math.max(0, (store.grants.get(`${userId}:${sid}`) ?? 0) - Date.now())
}

/** The user no longer needs the approval; the next critical action asks again. */
export function revokeStepUp(userId: string, sid: string): void {
  store.grants.delete(`${userId}:${sid}`)
}
