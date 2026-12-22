import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { decrypt } from '@/lib/auth-edge'
import { resolveLocale, defaultLocale } from '@/i18n'

const LANGUAGE_SETUP_PATH = '/language-setup'
const LOCALE_COOKIE = 'NEXT_LOCALE'

const PUBLIC_PATHS = new Set([
  '/login',
  '/api/auth/login',
  '/api/auth/setup',
  '/api/auth/status',
  '/api/auth/session-time',
  '/api/auth/change-language',
  '/install-agent.sh',
  '/install-agent.ps1',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/site.webmanifest',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
])

// Paths that require admin role
const ADMIN_PATHS_EXACT = new Set([
  '/settings/users',
])

// Paths that are blocked for viewer role
const VIEWER_BLOCKED_PATHS_PREFIX = ['/bulk-management', '/api/jobs']

function isViewerBlockedPath(pathname: string) {
  return VIEWER_BLOCKED_PATHS_PREFIX.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

function isAdminPath(pathname: string) {
  return (
    ADMIN_PATHS_EXACT.has(pathname) ||
    pathname.startsWith('/api/admin/') ||
    // Not used by agents or the UI; kept for manual admin use only
    pathname === '/api/register' || pathname.startsWith('/api/register/') ||
    pathname === '/api/agent-source' || pathname.startsWith('/api/agent-source/') ||
    pathname === '/settings' || pathname.startsWith('/settings/') ||
    pathname === '/audit-logs' || pathname.startsWith('/audit-logs/') ||
    pathname === '/api/audit-logs' || pathname.startsWith('/api/audit-logs/')
  )
}

// Paths without a browser session. Agent endpoints authenticate themselves
// (secret key per request); keep this list as narrow as possible – a bare
// '/api/agent' prefix would also match '/api/agent-source' etc.
function isBypassedPath(pathname: string) {
  return (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/agent/') ||
    pathname === '/api/agent-download' ||
    pathname.startsWith('/downloads/') ||
    pathname.startsWith('/ws/')
  )
}

function withLocaleCookie(request: NextRequest, response: NextResponse, locale: string) {
  response.cookies.set(LOCALE_COOKIE, locale, {
    path: '/',
    sameSite: 'lax',
    // A secure cookie would be dropped over plain http and set again on every request
    secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
  })
  return response
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const sessionToken = request.cookies.get('session')?.value
  const acceptLanguage = request.headers.get('accept-language')
  const currentLocaleCookie = request.cookies.get(LOCALE_COOKIE)?.value

  // Verbose logging removed — was causing I/O overhead on every request

  if (isBypassedPath(pathname)) {
    return NextResponse.next()
  }

  const session = sessionToken ? await decrypt(sessionToken) : null
  const preferredLocale = resolveLocale(
    session?.user?.language ?? currentLocaleCookie,
    acceptLanguage
  )

  const response = NextResponse.next()
  response.headers.set('x-locale', preferredLocale)
  response.headers.set('x-next-intl-locale', preferredLocale)
  
  // Only set the cookie if it's different from the current one
  if (currentLocaleCookie !== preferredLocale) {
    withLocaleCookie(request, response, preferredLocale)
  }

  // Public routes are always allowed
  if (PUBLIC_PATHS.has(pathname)) {
    // If a logged-in user hits /login, route them home or to language setup
    if (pathname === '/login' && session) {
      const target = session?.user?.language ? '/' : LANGUAGE_SETUP_PATH
      return withLocaleCookie(request, NextResponse.redirect(new URL(target, request.url)), preferredLocale)
    }
    return response
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return withLocaleCookie(request, NextResponse.redirect(new URL('/login', request.url)), preferredLocale)
  }

  // Enforce admin-only routes
  if (isAdminPath(pathname)) {
    const role = session?.user?.role
    if (role !== 'admin') {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 })
      }
      return withLocaleCookie(request, NextResponse.redirect(new URL('/', request.url)), preferredLocale)
    }
  }

  // Enforce viewer-blocked routes
  if (isViewerBlockedPath(pathname)) {
    const role = session?.user?.role
    if (role === 'viewer') {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Forbidden: Viewers cannot access bulk management' }, { status: 403 })
      }
      return withLocaleCookie(request, NextResponse.redirect(new URL('/', request.url)), preferredLocale)
    }
  }

  // Enforce language onboarding
  const missingLanguage = !session?.user?.language
  if (missingLanguage && !pathname.startsWith('/api/') && pathname !== LANGUAGE_SETUP_PATH) {
    return withLocaleCookie(request, NextResponse.redirect(new URL(LANGUAGE_SETUP_PATH, request.url)), preferredLocale)
  }
  if (!missingLanguage && pathname === LANGUAGE_SETUP_PATH) {
    return withLocaleCookie(request, NextResponse.redirect(new URL('/', request.url)), preferredLocale)
  }

  // Redirect authenticated users away from /login
  if (pathname === '/login') {
    const target = missingLanguage ? LANGUAGE_SETUP_PATH : '/'
    return withLocaleCookie(request, NextResponse.redirect(new URL(target, request.url)), preferredLocale)
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon and other icon/manifest assets
     * - ws/ (WebSocket connections)
     */
    '/((?!_next/static)(?!_next/image)(?!favicon\\.ico)(?!favicon\\.svg)(?!favicon-16x16\\.png)(?!favicon-32x32\\.png)(?!apple-touch-icon\\.png)(?!android-chrome-192x192\\.png)(?!android-chrome-512x512\\.png)(?!site\\.webmanifest)(?!ws/).*)',
  ],
}
