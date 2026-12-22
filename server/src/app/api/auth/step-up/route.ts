import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { confirmPassword } from '@/lib/confirm-password'
import { revokeStepUp, STEP_UP_TTL_MS } from '@/lib/session-state'

/**
 * POST /api/auth/step-up { password }
 *
 * Confirms the password before critical actions. The grant is kept on the
 * server for 5 minutes, bound to user and session; terminal, critical
 * commands and bulk jobs check it there.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const result = await confirmPassword(request, body?.password)
    if (!result.ok) return result.response
    return NextResponse.json({
      success: true,
      grantedUntil: new Date(result.grantedUntil).toISOString(),
      // For the countdown: the clock of the browser may differ
      validForSeconds: STEP_UP_TTL_MS / 1000,
    })
  } catch (error) {
    console.error('Step-up error:', error)
    return NextResponse.json({ error: 'Interner Serverfehler' }, { status: 500 })
  }
}

/** Ends the approval before the 5 minutes are over. */
export async function DELETE() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Keine aktive Sitzung' }, { status: 401 })
  revokeStepUp(session.user.id, session.sid)
  return NextResponse.json({ success: true })
}
