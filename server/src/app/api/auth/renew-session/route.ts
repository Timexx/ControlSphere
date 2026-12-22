import { NextRequest, NextResponse } from 'next/server'
import { issueSessionCookie } from '@/lib/auth'
import { confirmPassword } from '@/lib/confirm-password'
import { createAuditEntry, AuditActions } from '@/lib/audit'
import { clientIp } from '@/lib/client-ip'

/**
 * POST /api/auth/renew-session { password }
 *
 * Password confirmation for the bulk page: records the step-up grant and
 * extends the current session.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const result = await confirmPassword(request, body?.password)
    if (!result.ok) return result.response

    const { expires } = await issueSessionCookie(result.user, request, result.session.sid)
    await createAuditEntry({
      action: AuditActions.BULK_PAGE_ACCESS,
      eventType: 'bulk_auth',
      userId: result.user.id,
      severity: 'info',
      details: { ip: clientIp(request), method: 'password_reauth', expires: expires.toISOString() },
    })
    return NextResponse.json({ success: true, expires: expires.toISOString() })
  } catch (error) {
    console.error('Session renewal error:', error)
    return NextResponse.json({ error: 'Interner Serverfehler' }, { status: 500 })
  }
}
