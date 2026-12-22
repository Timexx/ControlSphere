'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import type { Machine, UpdateMachine } from './types'

export interface MachineSummary {
  /** null: no package scan yet, so the number is unknown */
  securityUpdates: number | null
  restartPending: boolean
}

export type LoadState = 'loading' | 'ready' | 'missing' | 'error'

export function useMachine(id: string) {
  const [machine, setMachine] = useState<Machine | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [summary, setSummary] = useState<MachineSummary | null>(null)
  const [latestAgentVersion, setLatestAgentVersion] = useState<string | null>(null)
  const machineRequest = useRef<AbortController | null>(null)
  const summaryRequest = useRef<AbortController | null>(null)

  const loadSummary = useCallback(async () => {
    summaryRequest.current?.abort()
    const controller = new AbortController()
    summaryRequest.current = controller
    try {
      const res = await fetch(`/api/vms/${id}/security/summary`, { cache: 'no-store', signal: controller.signal })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      if (!res.ok) return
      const data: { restartPending?: boolean; lastScan?: { securityUpdates?: number } | null } = await res.json()
      setSummary({
        securityUpdates: data.lastScan ? data.lastScan.securityUpdates ?? null : null,
        restartPending: data.restartPending === true,
      })
    } catch {
      // the last known summary stays; the security card reports its own errors
    }
  }, [id])

  const load = useCallback(async () => {
    machineRequest.current?.abort()
    const controller = new AbortController()
    machineRequest.current = controller
    // A failed refresh must not replace a page that already shows the machine
    const failed = () => setState((current) => (current === 'ready' ? current : 'error'))
    setState((current) => (current === 'ready' ? current : 'loading'))
    try {
      const res = await fetch(`/api/machines/${id}`, { cache: 'no-store', signal: controller.signal })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      if (res.status === 404 || res.status === 403) {
        setState('missing')
        return
      }
      if (!res.ok) return failed()
      const data: { machine: Machine } = await res.json()
      setMachine({
        ...data.machine,
        metrics: data.machine.metrics ?? [],
        ports: data.machine.ports ?? [],
        links: data.machine.links ?? [],
      })
      setState('ready')
    } catch {
      if (!controller.signal.aborted) failed()
    }
  }, [id])

  const reload = useCallback(() => {
    void load()
    void loadSummary()
  }, [load, loadSummary])

  useEffect(() => {
    reload()
    return () => {
      machineRequest.current?.abort()
      summaryRequest.current?.abort()
    }
  }, [reload])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/agent-manifest', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { version?: string | null } | null) => setLatestAgentVersion(data?.version ?? null))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const update = useCallback<UpdateMachine>((change) => {
    setMachine((current) => current && change(current))
  }, [])

  useRealtimeMessages((data) => {
    if (data.machineId !== id) return
    if (data.type === 'machine_status_changed') {
      update((m) => ({ ...m, status: data.status }))
      if (data.status === 'online') reload()
    } else if (data.type === 'machine_heartbeat') {
      update((m) => ({ ...m, status: 'online', lastSeen: data.timestamp || new Date().toISOString() }))
    } else if (data.type === 'machine_metrics') {
      update((m) => ({ ...m, metrics: [data.metrics] }))
    } else if (data.type === 'vulnerabilities_updated' || data.type === 'scan_completed') {
      void loadSummary()
    }
  }, reload)

  return { machine, state, summary, latestAgentVersion, reload, update }
}
