'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import type { Pulse, Situation } from '@/types/overview'
import type { OverviewMachine } from './situation'

/** The server caches the situation this long. */
const SITUATION_DELAY_MS = 16_000
const PULSE_REFRESH_MS = 5 * 60_000
const HISTORY = 60
const SITUATION_EVENTS = new Set(['vulnerabilities_updated', 'scan_completed', 'security_events_resolved', 'security_event'])

export interface Source<T> {
  data: T | null
  failed: boolean
}

/** url and pick must be constants: only the first ones are used. */
function useSource<T>(url: string, pick: (body: unknown) => T) {
  const [state, setState] = useState<Source<T>>({ data: null, failed: false })
  const latest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latest.current
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = pick(await res.json())
      if (request === latest.current) setState({ data, failed: false })
    } catch (error) {
      console.error(`Failed to load ${url}:`, error)
      if (request === latest.current) setState((prev) => ({ data: prev.data, failed: true }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return [state, load, setState] as const
}

const pickMachines = (body: unknown) => (body as { machines: OverviewMachine[] }).machines
const pickSituation = (body: unknown) => body as Situation
const pickPulse = (body: unknown) => body as Pulse
const pickVersion = (body: unknown) => (body as { version: string | null }).version

export function useOverview() {
  const [machines, loadMachines, setMachines] = useSource('/api/machines', pickMachines)
  const [situation, loadSituation] = useSource('/api/overview/situation', pickSituation)
  const [pulse, loadPulse] = useSource('/api/overview/pulse', pickPulse)
  const [agent, loadAgent] = useSource('/api/agent-manifest', pickVersion)
  const delayed = useRef<{ timer: ReturnType<typeof setTimeout> | null; again: boolean }>({ timer: null, again: false })

  const retry = useCallback(() => {
    void loadMachines()
    void loadSituation()
    void loadPulse()
    void loadAgent()
  }, [loadMachines, loadSituation, loadPulse, loadAgent])

  useEffect(() => {
    retry()
    const timer = setInterval(() => void loadPulse(), PULSE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [retry, loadPulse])

  // Not restarted by further events, so that a steady stream of them cannot postpone it forever
  const refreshSituation = useCallback(() => {
    const state = delayed.current
    if (state.timer) {
      state.again = true
      return
    }
    const run = () => {
      void loadSituation()
      state.timer = state.again ? setTimeout(run, SITUATION_DELAY_MS) : null
      state.again = false
    }
    state.timer = setTimeout(run, SITUATION_DELAY_MS)
  }, [loadSituation])

  useEffect(() => {
    const state = delayed.current
    return () => {
      if (state.timer) clearTimeout(state.timer)
      state.timer = null
    }
  }, [])

  const patch = (id: unknown, change: (m: OverviewMachine) => OverviewMachine) =>
    setMachines((prev) => prev.data
      ? { ...prev, data: prev.data.map((m) => (m.id === id ? change(m) : m)) }
      : prev)

  // Kept beside the machines so that a refetch does not drop it
  const history = useRef(new Map<string, number[]>())

  useRealtimeMessages(
    (message) => {
      if (SITUATION_EVENTS.has(message.type)) refreshSituation()

      if (message.type === 'command_completed' && typeof message.commandId === 'string' && message.commandId.startsWith('bulk-')) {
        void loadMachines()
      } else if (message.type === 'machine_registered') {
        setMachines((prev) => !prev.data || prev.data.some((m) => m.id === message.machine.id)
          ? prev
          : { ...prev, data: [...prev.data, { ...message.machine, metrics: [] }] })
        refreshSituation()
      } else if (message.type === 'machine_status_changed') {
        patch(message.machineId, (m) => ({ ...m, status: message.status }))
      } else if (message.type === 'machine_heartbeat') {
        patch(message.machineId, (m) => ({ ...m, status: 'online', lastSeen: message.timestamp || new Date().toISOString() }))
      } else if (message.type === 'machine_metrics') {
        const cpu: unknown = message.metrics?.cpuUsage
        if (typeof cpu === 'number') {
          const values = history.current.get(message.machineId) ?? []
          history.current.set(message.machineId, [...values, cpu].slice(-HISTORY))
        }
        patch(message.machineId, (m) => ({
          ...m,
          metrics: [message.metrics],
          lastSeen: message.timestamp || m.lastSeen,
          history: history.current.get(m.id),
        }))
      }
    },
    retry,
  )

  return { machines, situation, pulse, latestAgent: agent.data, retry }
}
