import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { stepUpRemainingMs } from '@/lib/session-state'

export const dynamic = 'force-dynamic'

/** Remaining time of the session and of the password approval in seconds, plus the user for the UI. */
export async function GET() {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ remainingTime: null }, { status: 401 })
    }
    return NextResponse.json({
      remainingTime: Math.max(0, session.exp - Math.floor(Date.now() / 1000)),
      role: session.user.role,
      userId: session.user.id,
      username: session.user.username,
      stepUpSeconds: Math.floor(stepUpRemainingMs(session.user.id, session.sid) / 1000),
    })
  } catch (error) {
    console.error('Session time error:', error)
    return NextResponse.json({ remainingTime: null }, { status: 500 })
  }
}
