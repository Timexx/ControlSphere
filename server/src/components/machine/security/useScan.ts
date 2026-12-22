'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import { useToast } from '@/components/ui/Toast'
import { HttpError, request } from '@/lib/request'

const START_TIMEOUT_MS = 30_000
/** Same as the server: a scan that reports nothing for so long has died. */
const STALL_TIMEOUT_MS = 15 * 60 * 1000

const PHASES = ['starting', 'running', 'inventory', 'integrity', 'config', 'finalizing']
const ERRORS = ['agent_offline', 'machine_key_missing', 'server_starting', 'dispatch_failed']

export interface ScanProgress {
  progress: number
  phase: string
  etaSeconds: number | null
}

function readProgress(raw: unknown): ScanProgress | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<Record<keyof ScanProgress, unknown>>
  const phase = typeof value.phase === 'string' && PHASES.includes(value.phase) ? value.phase : 'running'
  return {
    phase: value.phase === 'failed' ? 'failed' : phase,
    progress: typeof value.progress === 'number' ? Math.min(100, Math.max(0, value.progress)) : 0,
    etaSeconds: typeof value.etaSeconds === 'number' ? value.etaSeconds : null,
  }
}

export function useScan(machineId: string, online: boolean) {
  const t = useTranslations('machineSecurity.scan')
  const toast = useToast()
  const [starting, setStarting] = useState(false)
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [eta, setEta] = useState<number | null>(null)
  // Set as soon as a live message arrived, which is newer than a restored state
  const sequence = useRef(0)
  const running = useRef(false)
  const active = starting || progress !== null

  useEffect(() => {
    running.current = active
  }, [active])

  const reset = useCallback(() => {
    running.current = false
    setStarting(false)
    setProgress(null)
  }, [])

  const restore = useCallback(async () => {
    const seq = ++sequence.current
    try {
      const data = await request<{ scanProgress?: unknown }>(`/api/vms/${machineId}/security`)
      if (seq !== sequence.current) return
      const restored = readProgress(data.scanProgress)
      setProgress(restored && restored.phase !== 'failed' ? restored : null)
      setStarting(false)
    } catch (error) {
      console.error('Failed to restore the scan state', error)
    }
  }, [machineId])

  useEffect(() => {
    const requests = sequence
    void restore()
    return () => {
      requests.current++
    }
  }, [restore])

  useRealtimeMessages((message) => {
    if (message.machineId !== machineId) return
    if (message.type === 'scan_progress') {
      const next = readProgress(message.progress)
      if (!next) return
      sequence.current++
      if (next.phase === 'failed') {
        reset()
        toast(t('failed'), { tone: 'crit' })
        return
      }
      running.current = true
      setStarting(false)
      setProgress(next)
    }
    if (message.type === 'scan_completed') {
      sequence.current++
      // The agent also scans on its own; only a visible scan is worth a notice
      if (running.current) toast(t('completed'), { tone: 'ok' })
      reset()
    }
  }, () => void restore())

  useEffect(() => {
    if (!online) reset()
  }, [online, reset])

  useEffect(() => {
    if (!starting || progress) return
    const timer = setTimeout(() => {
      reset()
      toast(t('timeout'), { tone: 'warn' })
    }, START_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [starting, progress, reset, toast, t])

  useEffect(() => {
    if (!progress) return
    const timer = setTimeout(() => {
      reset()
      toast(t('timeout'), { tone: 'warn' })
    }, STALL_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [progress, reset, toast, t])

  useEffect(() => {
    setEta(progress?.etaSeconds ?? null)
    if (progress?.etaSeconds == null) return
    const timer = setInterval(() => setEta((left) => (left === null ? null : Math.max(0, left - 1))), 1000)
    return () => clearInterval(timer)
  }, [progress])

  const start = useCallback(async () => {
    if (running.current) return
    running.current = true
    sequence.current++
    setStarting(true)
    try {
      await request(`/api/machines/${machineId}/scan`, { method: 'POST' })
    } catch (error) {
      console.error('Failed to start the scan', error)
      reset()
      const code = error instanceof HttpError ? error.code : null
      const status = error instanceof HttpError ? error.status : null
      const key =
        status === null ? 'connection'
          : status === 403 ? 'forbidden'
            : status === 404 ? 'notFound'
              : code && ERRORS.includes(code) ? `errors.${code}` : 'notStarted'
      toast(t(key), { tone: 'crit' })
    }
  }, [machineId, reset, toast, t])

  return {
    active,
    progress: active ? progress ?? { progress: 1, phase: 'starting', etaSeconds: null } : null,
    eta,
    start,
  }
}
