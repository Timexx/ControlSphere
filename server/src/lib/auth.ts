import { randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { SESSION_COOKIE, signSessionToken, verifySessionToken, type SessionPayload } from './session-token'
import { isSessionRevoked, noteSessionIssued } from './session-state'
import { getUserState } from './user-state'
import type { UserRole } from './authorization'

/**
 * Node.js runtime auth functions, used by API routes and server components.
 *
 * JWT_SECRET is created once by SecretKeyManager when the server starts for
 * the first time. It is never replaced here: it also decrypts the stored
 * machine keys, so a new value would lock out every agent.
 */

export { verifySessionToken as decrypt } from './session-token'

/**
 * Current session, or null. Role and active flag come from the DB (30 s
 * cache), not from the cookie, so role changes and deactivated accounts take
 * effect without waiting for the cookie to expire.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const session = await verifySessionToken(store.get(SESSION_COOKIE)?.value)
  if (!session) return null

  const state = isSessionRevoked(session.sid) ? null : await getUserState(session.user.id)
  if (!state?.active) {
    // The middleware only sees the signature and would keep sending this
    // browser from /login back to the app, so take the cookie away.
    try { store.delete(SESSION_COOKIE) } catch { /* read-only in server components */ }
    return null
  }
  return { ...session, user: { ...session.user, role: state.role } }
}

/** Whether the browser talks https to us, directly or through a proxy. */
export function isHttpsRequest(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (forwarded === 'https') return true
  return new URL(request.url).protocol === 'https:'
}

/**
 * The only place that sets the session cookie (login, setup, refresh, renew,
 * language change). Pass `sid` to extend an existing session; without it a
 * new session starts.
 */
export async function issueSessionCookie(
  user: { id: string; username: string; language?: string | null; role: string },
  request: Request,
  sid: string = randomUUID()
): Promise<{ sid: string; expires: Date }> {
  const role: UserRole = user.role === 'admin' || user.role === 'user' ? user.role : 'viewer'
  const { token, exp } = await signSessionToken(
    { id: user.id, username: user.username, language: user.language ?? null, role },
    sid
  )
  noteSessionIssued(sid, exp)
  const expires = new Date(exp * 1000)
  ;(await cookies()).set(SESSION_COOKIE, token, {
    expires,
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
  })
  return { sid, expires }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}
