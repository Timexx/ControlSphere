import { NextResponse } from 'next/server'
import { getSession, issueSessionCookie } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No active session' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, username: true, language: true, role: true, active: true },
    })
    if (!user || !user.active) {
      return NextResponse.json({ error: 'Account deactivated' }, { status: 403 })
    }

    await issueSessionCookie(user, request, session.sid)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Session refresh error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
