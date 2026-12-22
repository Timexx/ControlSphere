'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import { request } from '@/lib/request'
import type { Machine } from './types'

export function useMachines() {
  const [machines, setMachines] = useState<Machine[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((n) => n + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    request<{ machines: Machine[] }>('/api/machines', { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        setMachines(data.machines)
        setFailed(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [version])

  useRealtimeMessages((data) => {
    // Loaded again rather than appended: the server filters what this user may use
    if (data.type === 'machine_registered') reload()
    if (data.type === 'machine_status_changed') {
      setMachines((list) => list && list.map((m) => (m.id === data.machineId ? { ...m, status: data.status } : m)))
    }
  }, reload)

  return { machines, failed, reload }
}
