'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import type { Role } from './routes'

/** Live messages after which the number of findings may have changed. */
const FINDING_MESSAGES = new Set(['vulnerabilities_updated', 'scan_completed', 'security_events_resolved'])
/** The server caches the numbers for 15 s. */
const FINDING_DELAY_MS = 16_000
const POLL_MS = 120_000

/** What the dots in the navigation stand for. */
export function useShellStatus(role: Role | null, pathname: string) {
  const [hasCritical, setHasCritical] = useState(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const findingTimer = useRef<ReturnType<typeof setTimeout>>()
  const inSettings = pathname.startsWith('/settings')

  const loadFindings = useCallback(async () => {
    try {
      const res = await fetch('/api/security/vulnerabilities', { cache: 'no-store' })
      if (res.status === 401) window.location.href = '/login'
      if (!res.ok) return
      const data: { critical?: number } = await res.json()
      setHasCritical((data.critical ?? 0) > 0)
    } catch (error) {
      console.error('Failed to fetch vulnerability summary:', error)
    }
  }, [])

  useEffect(() => {
    const loadIfVisible = () => {
      if (document.visibilityState === 'visible') void loadFindings()
    }
    void loadFindings()
    const interval = setInterval(loadIfVisible, POLL_MS)
    document.addEventListener('visibilitychange', loadIfVisible)
    return () => {
      clearInterval(interval)
      clearTimeout(findingTimer.current)
      document.removeEventListener('visibilitychange', loadIfVisible)
    }
  }, [loadFindings])

  useRealtimeMessages((message) => {
    if (message.type === 'update_available') setUpdateAvailable(true)
    if (!FINDING_MESSAGES.has(message.type)) return
    clearTimeout(findingTimer.current)
    findingTimer.current = setTimeout(loadFindings, FINDING_DELAY_MS)
  }, () => {
    void loadFindings()
  })

  // Again after a visit to the settings, where an update is installed or dismissed
  useEffect(() => {
    if (role !== 'admin') return
    fetch('/api/admin/server-update/check')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; dismissed?: boolean } | null) => {
        if (data) setUpdateAvailable(Boolean(data.available && !data.dismissed))
      })
      .catch(() => {})
  }, [role, inSettings])

  return { hasCritical, updateAvailable: role === 'admin' && updateAvailable }
}
