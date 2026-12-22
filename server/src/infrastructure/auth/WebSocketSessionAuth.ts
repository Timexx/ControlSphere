import type { IncomingMessage } from 'http'
import { SESSION_COOKIE, verifySessionToken } from '../../lib/session-token'
import { isSessionLive } from '../../lib/session-state'
import type { WebSessionContext } from '../../types/auth'

export type WebSocketAuthResult =
  | { ok: true; context: WebSessionContext }
  | { ok: false; status: 401 | 403; reason: string }

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return null
  }
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  return (Array.isArray(value) ? value[0] : value)?.split(',')[0]?.trim().toLowerCase()
}

export function readCookie(cookieHeader: string | undefined, name: string): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim() || null
  }
  return null
}

/**
 * Browsers send cookies with cross-site WebSocket requests, too, so the page
 * that opens the socket must be ours: Origin has to match the host the
 * request was made to, or the configured server URL.
 */
export function isAllowedOrigin(request: IncomingMessage, serverUrl?: string | null): boolean {
  const origin = hostOf(header(request, 'origin'))
  if (!origin) return false
  return [header(request, 'host'), header(request, 'x-forwarded-host'), hostOf(serverUrl)].includes(origin)
}

/** Authenticates `/ws/web` upgrades with the HttpOnly session cookie. */
export function createWebSocketSessionAuth(getServerUrl: () => Promise<string | null>) {
  return async (request: IncomingMessage): Promise<WebSocketAuthResult> => {
    if (!isAllowedOrigin(request) && !isAllowedOrigin(request, await getServerUrl())) {
      return { ok: false, status: 403, reason: 'origin not allowed' }
    }
    const session = await verifySessionToken(readCookie(request.headers.cookie, SESSION_COOKIE))
    if (!session || !isSessionLive(session.sid, session.exp)) {
      return { ok: false, status: 401, reason: 'no valid session' }
    }
    return { ok: true, context: { userId: session.user.id, sid: session.sid, exp: session.exp } }
  }
}
