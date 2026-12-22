import { cookies, headers } from 'next/headers'
import { resolveLocale, type Locale } from '@/i18n'
import { decrypt } from '@/lib/auth'

/** The language of the signed-in user, else the cookie, else the browser. */
export async function resolveRequestLocale(): Promise<Locale> {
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
