import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/** Remaining session time in seconds, plus role and id for the UI. */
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
    })
  } catch (error) {
    console.error('Session time error:', error)
    return NextResponse.json({ remainingTime: null }, { status: 500 })
  }
}
