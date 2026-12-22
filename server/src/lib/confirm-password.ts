import { NextResponse } from 'next/server'
import { prisma } from './prisma'
import { getSession, verifyPassword } from './auth'
import { grantStepUp } from './session-state'
import { beginAttempt, recordSuccess } from './login-throttle'
import { clientIp } from './client-ip'
import { createAuditEntry, AuditActions } from './audit'
import type { SessionPayload } from './session-token'

type ConfirmResult =
  | {
      ok: true
      session: SessionPayload
      user: { id: string; username: string; language: string | null; role: string }
      grantedUntil: number
    }
  | { ok: false; response: NextResponse }

function fail(status: number, error: string, extra: Record<string, unknown> = {}, headers?: HeadersInit): ConfirmResult {
  return { ok: false, response: NextResponse.json({ error, ...extra }, { status, headers }) }
}

/**
 * Checks the password of the logged-in user and records a step-up grant for
 * this session. Shares the attempt limit with the login.
 */
export async function confirmPassword(request: Request, password: unknown): Promise<ConfirmResult> {
  const session = await getSession()
  if (!session) return fail(401, 'Keine aktive Sitzung', { code: 'no_session' })
  if (typeof password !== 'string' || !password) return fail(400, 'Passwort erforderlich', { code: 'password_missing' })

  const ip = clientIp(request)
  const attempt = beginAttempt(ip, session.user.username)
  if (!attempt.allowed) {
    return fail(
      429,
      `Zu viele Versuche. Bitte in ${attempt.retryAfterSeconds} Sekunden erneut versuchen.`,
      { code: 'too_many_attempts', retryAfterSeconds: attempt.retryAfterSeconds },
      { 'Retry-After': String(attempt.retryAfterSeconds) }
    )
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, username: true, password: true, language: true, role: true, active: true },
  })
  if (!user || !user.active) return fail(401, 'Keine aktive Sitzung', { code: 'no_session' })

  if (!(await verifyPassword(password, user.password))) {
    await createAuditEntry({
      action: AuditActions.STEP_UP_FAILED,
      userId: user.id,
      severity: 'warn',
      details: { ip },
    })
    return fail(401, 'Falsches Passwort', { code: 'wrong_password' })
  }

  recordSuccess(ip, session.user.username)
  const grantedUntil = grantStepUp(user.id, session.sid)
  return {
    ok: true,
    session,
    user: { id: user.id, username: user.username, language: user.language ?? null, role: user.role },
    grantedUntil,
  }
}
