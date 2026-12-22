import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { NextIntlClientProvider } from 'next-intl'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import './globals.css'
import { decrypt } from '@/lib/auth'
import { resolveLocale, defaultLocale } from '@/i18n'
import { parseTheme, THEME_COOKIE } from '@/theme/theme'

export const metadata: Metadata = {
  title: 'ControlSphere',
  description: 'Modern VM management and monitoring system',
  icons: {
    icon: [
      // Browsers keep an old icon for a long time; a new number shows a new one
      { url: '/favicon.ico?v=2', sizes: '16x16 32x32 48x48' },
      { url: '/favicon.svg?v=2', sizes: 'any', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png?v=2', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png?v=2', sizes: '16x16', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png?v=2',
    shortcut: '/favicon.ico?v=2',
  },
  manifest: '/site.webmanifest',
}

async function resolveRequestLocale() {
  const cookieStore = await cookies()
  const sessionToken = cookieStore.get('session')?.value
  const localeCookie = cookieStore.get('NEXT_LOCALE')?.value
  const acceptLanguage = (await headers()).get('accept-language')

  let sessionLanguage: string | null = null
  if (sessionToken) {
    try {
      const payload = await decrypt(sessionToken)
      sessionLanguage = (payload as any)?.user?.language || null
    } catch (error) {
      console.error('Failed to resolve session language', error)
    }
  }

  return resolveLocale(sessionLanguage ?? localeCookie, acceptLanguage)
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await resolveRequestLocale()
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value)
  
  // Safely load messages, fallback to default if not found
  let messages: any = {}
  try {
    messages = (await import(`@/messages/${locale}`)).default
  } catch {
    messages = (await import(`@/messages/${defaultLocale}`)).default
  }

  return (
    // The theme can change without a reload, so the attribute may differ from the first render
    <html lang={locale} data-theme={theme} className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
