import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, isHttpsRequest, issueSessionCookie } from '@/lib/auth'
import { defaultLocale, locales } from '@/i18n'

const SUPPORTED_LANGUAGES = new Set(locales)

function normalizeLanguage(lang: unknown): string | null {
  if (!lang || typeof lang !== 'string') return null
  const short = lang.toLowerCase().split('-')[0]
  return SUPPORTED_LANGUAGES.has(short as (typeof locales)[number]) ? short : null
}

export async function POST(request: Request) {
  try {
    const session = await getSession()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const requestedLanguage = normalizeLanguage(body.language)

    if (!requestedLanguage) {
      return NextResponse.json({ error: 'Invalid language' }, { status: 400 })
    }

    // First check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
    })

    if (!existingUser) {
      const response = NextResponse.json({ error: 'User not found' }, { status: 404 })
      // Clear invalid session
      response.cookies.delete('session')
      response.cookies.delete('NEXT_LOCALE')
      return response
    }

    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: { language: requestedLanguage },
      select: { id: true, username: true, language: true, role: true },
    })

    // Check if server has already been configured
    const serverConfig = await prisma.serverConfig.findUnique({
      where: { id: 'global' },
      select: { serverUrl: true },
    })
    const needsServerSetup = user.role === 'admin' && !serverConfig?.serverUrl

    await issueSessionCookie(user, request, session.sid)

    const response = NextResponse.json({ 
      success: true, 
      language: user.language, 
      role: user.role,
      needsServerSetup 
    })

    response.cookies.set('NEXT_LOCALE', user.language || defaultLocale, {
      path: '/',
      sameSite: 'lax',
      secure: isHttpsRequest(request),
    })

    return response
  } catch (error) {
    console.error('[API /api/user/language] Failed to update language', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
