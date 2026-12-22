import { NextRequest, NextResponse } from 'next/server'
import { getSession, isHttpsRequest, issueSessionCookie } from '@/lib/auth'
import { locales } from '@/i18n'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const language = body?.language
    if (!language || !locales.includes(language)) {
      return NextResponse.json({ error: 'Invalid language' }, { status: 400 })
    }

    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = await prisma.user.update({ where: { id: session.user.id }, data: { language } })
    await issueSessionCookie(user, request, session.sid)

    const response = NextResponse.json({ success: true })
    response.cookies.set('NEXT_LOCALE', language, {
      httpOnly: false,
      secure: isHttpsRequest(request),
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365, // 1 year
      path: '/',
    })
    return response
  } catch (error) {
    console.error('Change language error:', error)
    return NextResponse.json({ error: 'Failed to change language' }, { status: 500 })
  }
}
