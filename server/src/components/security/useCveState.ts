'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useToast } from '@/components/ui/Toast'
import { HttpError, request } from '@/lib/request'

const SYNC_POLL_MS = 3_000
const IDLE_POLL_MS = 60_000

export interface CveState {
  status: 'syncing' | 'error' | 'idle'
  progress: { done: number; total: number } | null
  lastSync: string | null
  error: string | null
  totalCves: number | null
}

/** State of the vulnerability database and the button that refreshes it. */
export function useCveState(onFinished: () => void) {
  const t = useTranslations('security.database')
  const toast = useToast()
  const [state, setState] = useState<CveState | null>(null)
  const [failed, setFailed] = useState(false)
  const [starting, setStarting] = useState(false)
  // Answers of requests older than the newest one are dropped
  const latest = useRef(0)
  const wasSyncing = useRef(false)
  const finished = useRef(onFinished)
  const syncing = state?.status === 'syncing'

  useEffect(() => {
    finished.current = onFinished
  })

  const load = useCallback(async () => {
    const own = ++latest.current
    try {
      const data = await request<CveState>('/api/security/cve')
      if (own !== latest.current) return
      setState(data)
      setFailed(false)
    } catch (error) {
      console.error('Failed to fetch the state of the vulnerability check', error)
      if (own === latest.current) setFailed(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void load()
    }, syncing ? SYNC_POLL_MS : IDLE_POLL_MS)
    return () => clearInterval(timer)
  }, [syncing, load])

  useEffect(() => {
    if (syncing) {
      wasSyncing.current = true
    } else if (state && wasSyncing.current) {
      wasSyncing.current = false
      finished.current()
    }
  }, [syncing, state])

  const start = useCallback(async () => {
    setStarting(true)
    try {
      const data = await request<CveState & { accepted: boolean }>('/api/security/cve', { method: 'POST' })
      latest.current++
      setState(data.accepted ? { ...data, status: 'syncing' } : data)
      setFailed(false)
      toast(t(data.accepted ? 'started' : 'alreadyRunning'), { tone: data.accepted ? 'ok' : 'neutral' })
    } catch (error) {
      console.error('Failed to start the vulnerability check', error)
      const status = error instanceof HttpError ? error.status : null
      toast(t(status === 403 ? 'forbidden' : status === 503 ? 'serverStarting' : 'startFailed'), { tone: 'crit' })
    } finally {
      setStarting(false)
    }
  }, [t, toast])

  return { state, failed, starting, start, retry: load }
}
