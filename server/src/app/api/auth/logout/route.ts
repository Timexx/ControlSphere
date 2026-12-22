import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { decrypt } from '@/lib/auth'
import { revokeSession } from '@/lib/session-state'
import { SESSION_COOKIE } from '@/lib/session-token'

export async function POST() {
  const store = await cookies()
  // Copies of the cookie, open WebSockets and step-up grants end here too
  const session = await decrypt(store.get(SESSION_COOKIE)?.value)
  if (session) revokeSession(session.sid)
  store.set(SESSION_COOKIE, '', { expires: new Date(0), path: '/' })
  return NextResponse.json({ success: true })
}
