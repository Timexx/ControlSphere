import { NextRequest, NextResponse } from 'next/server'
import { confirmPassword } from '@/lib/confirm-password'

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
    return NextResponse.json({ success: true, grantedUntil: new Date(result.grantedUntil).toISOString() })
  } catch (error) {
    console.error('Step-up error:', error)
    return NextResponse.json({ error: 'Interner Serverfehler' }, { status: 500 })
  }
}
