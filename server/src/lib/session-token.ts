import { SignJWT, jwtVerify } from 'jose'

/**
 * Session JWT: the one place that signs and verifies it.
 *
 * Shared by API routes (lib/auth.ts), the Edge middleware (lib/auth-edge.ts)
 * and the WebSocket upgrade in the custom server. Therefore: no Node-only
 * APIs, no `@/` imports, and no secret access at import time (`next build`
 * runs without one).
 */

export const SESSION_COOKIE = 'session'
export const SESSION_TTL_SECONDS = 30 * 60

export interface SessionTokenUser {
  id: string
  username: string
  language?: string | null
  role: 'admin' | 'user' | 'viewer'
}

export interface SessionPayload {
  user: SessionTokenUser
  /** Stable id of the login; survives refreshes, step-up grants hang on it. */
  sid: string
  /** Unix seconds */
  exp: number
}

function getKey(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error(
      'JWT_SECRET is missing or shorter than 32 characters. ' +
      'Restore the original value in server/.env; it also decrypts the stored machine keys.'
    )
  }
  return new TextEncoder().encode(secret)
}

export async function signSessionToken(user: SessionTokenUser, sid: string): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  const token = await new SignJWT({
    user: { id: user.id, username: user.username, language: user.language ?? null, role: user.role },
    sid,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(getKey())
  return { token, exp }
}

/** Returns the payload, or null for anything invalid, expired or without `sid`. */
export async function verifySessionToken(token: string | null | undefined): Promise<SessionPayload | null> {
  if (!token) return null
  const key = getKey()
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    const user = payload.user as SessionTokenUser | undefined
    if (typeof payload.sid !== 'string' || !payload.sid) return null
    if (typeof payload.exp !== 'number') return null
    if (!user || typeof user.id !== 'string' || !user.id) return null
    return { user, sid: payload.sid, exp: payload.exp }
  } catch {
    return null
  }
}
