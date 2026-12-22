'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import { useLoad } from '@/hooks/useLoad'
import type { SecuritySources, Situation } from '@/types/overview'
import type { SecurityMachine } from './situation'

const REFRESH_MS = 30_000
/** Bursts of live events lead to one reload. */
const DELAY_MS = 2_000
const EVENTS = new Set([
  'vulnerabilities_updated', 'scan_completed', 'security_event', 'security_events_resolved', 'machine_status_changed',
])

export function useSecurityData() {
  const [version, setVersion] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const refresh = useCallback(() => setVersion((n) => n + 1), [])

  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    const interval = setInterval(onVisible, REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(interval)
      clearTimeout(timer.current)
      timer.current = undefined
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  useRealtimeMessages((message) => {
    if (!EVENTS.has(message.type) || timer.current) return
    timer.current = setTimeout(() => {
      timer.current = undefined
      refresh()
    }, DELAY_MS)
  }, refresh)

  const machines = useLoad<{ items: SecurityMachine[] }>('/api/security/overview', version)
  const sources = useLoad<SecuritySources>('/api/security/sources', version)
  const situation = useLoad<Situation>('/api/overview/situation', version)

  return { machines, sources, situation, refresh }
}
