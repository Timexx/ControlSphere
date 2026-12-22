'use client'

import { useCallback, useRef, useState } from 'react'
import { useRealtime, useRealtimeMessages } from '@/components/RealtimeProvider'
import { newRequestId } from '@/lib/request-id'
import type { TerminalTarget } from './tabs'
import { createRun, hasEnded, isActive, receive, type UpdateRun } from './update-run'

type Runs = Readonly<Record<string, UpdateRun>>

/**
 * The latest update of each machine. It runs as a command of the agent and not
 * as input of a shell: closing the tab or the browser must not interrupt the
 * package manager.
 */
export function useUpdateRuns(onEnd: (run: UpdateRun) => void) {
  const { socket } = useRealtime()
  const [runs, setRuns] = useState<Runs>({})
  // Messages can arrive faster than React renders
  const current = useRef<Runs>(runs)

  const store = useCallback((next: Runs) => {
    current.current = next
    setRuns(next)
  }, [])

  const send = useCallback((message: Record<string, unknown>) => {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(message))
    return true
  }, [socket])

  /** False if there is no connection or the machine is already being updated. */
  const start = useCallback((target: TerminalTarget, label: string, packages: string[] | 'all') => {
    if (isActive(current.current[target.id])) return false
    const commandId = newRequestId('pkg')
    if (!send({ type: 'update_packages', machineId: target.id, commandId, packages })) return false
    store({ ...current.current, [target.id]: createRun(commandId, target, label) })
    return true
  }, [send, store])

  const cancel = useCallback((machineId: string) => {
    const run = current.current[machineId]
    if (run?.state !== 'running' || !send({ type: 'cancel_command', machineId, commandId: run.commandId })) return
    store({ ...current.current, [machineId]: { ...run, state: 'cancelling', errorCode: null } })
  }, [send, store])

  useRealtimeMessages((message) => {
    if (typeof message.commandId !== 'string') return
    const run = Object.values(current.current).find(({ commandId }) => commandId === message.commandId)
    if (!run) return
    const next = receive(run, message)
    if (next === run) return
    store({ ...current.current, [run.target.id]: next })
    if (!hasEnded(next)) return
    // Also after a failure: some packages may have been installed
    if (next.state === 'finished') send({ type: 'trigger_scan', machineId: run.target.id })
    onEnd(next)
  }, () => {
    // Better than blocking every action for good; a later message brings the state back
    store(Object.fromEntries(Object.entries(current.current).map(
      ([id, run]) => [id, isActive(run) ? { ...run, state: 'unknown' as const } : run],
    )))
  })

  return { runs, start, cancel }
}
