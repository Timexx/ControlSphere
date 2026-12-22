'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { UserRole } from '@/lib/authorization'

const POLL_MS = 30_000
/** From here on the remaining time is updated every second. */
const COUNTDOWN_SECONDS = 120

interface Session {
  /** null until the first answer */
  role: UserRole | null
  username: string | null
  /** Seconds until the login expires, null if unknown. Exact below two minutes. */
  remaining: number | null
  /** Seconds the password approval was still valid for when it was last read */
  stepUpSeconds: number
  /** Extends the login. */
  refresh(): Promise<boolean>
}

const SessionContext = createContext<Session | null>(null)

const toLogin = () => {
  window.location.href = '/login'
}

export default function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Pick<Session, 'role' | 'username' | 'stepUpSeconds'>>({ role: null, username: null, stepUpSeconds: 0 })
  const [remaining, setRemaining] = useState<number | null>(null)
  const expiresAt = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session-time', { cache: 'no-store' })
      if (res.status === 401) return toLogin()
      if (!res.ok) return
      const data = await res.json()
      setUser((current) =>
        current.role === data.role && current.username === data.username && current.stepUpSeconds === data.stepUpSeconds
          ? current
          : { role: data.role, username: data.username, stepUpSeconds: data.stepUpSeconds })
      expiresAt.current = Date.now() + data.remainingTime * 1000
      setRemaining(data.remainingTime)
    } catch {
      // Without a connection nothing is known about the session; the next poll tries again
    }
  }, [])

  const refresh = useCallback(async () => {
    const res = await fetch('/api/auth/refresh', { method: 'POST' }).catch(() => null)
    if (!res?.ok) return false
    await load()
    return true
  }, [load])

  useEffect(() => {
    void load()
    const poll = setInterval(load, POLL_MS)
    const tick = setInterval(() => {
      if (expiresAt.current === null) return
      const seconds = Math.ceil((expiresAt.current - Date.now()) / 1000)
      if (seconds > COUNTDOWN_SECONDS) return
      setRemaining(Math.max(0, seconds))
      // The server decides, another tab may have extended the login
      if (seconds <= 0) {
        expiresAt.current = null
        void load()
      }
    }, 1000)
    const wake = () => {
      if (document.visibilityState === 'visible') void load()
    }
    // Sent by dialogs that renew the login themselves
    window.addEventListener('session-renewed', load)
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
      window.removeEventListener('session-renewed', load)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [load])

  const value = useMemo(() => ({ ...user, remaining, refresh }), [user, remaining, refresh])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession needs a SessionProvider')
  return session
}
