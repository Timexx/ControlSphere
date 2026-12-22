'use client'

import { useCallback, useEffect, useState } from 'react'

export type CommandState = 'running' | 'cancelling' | 'finished' | 'refused'

export interface CommandResult {
  state: CommandState
  output: string
  exitCode: number | null
  reason: string | null
  errorCode: string | null
  startedAt: number
  finishedAt: number | null
  connected: boolean
  cancel(): void
}

/** Only the tail of the output is kept (UTF-16 units). */
const MAX_OUTPUT = 1024 * 1024
const FLUSH_MS = 50
/** Large output is expensive to re-render, so update it less often. */
const LARGE_OUTPUT = 200 * 1024
const LARGE_FLUSH_MS = 250

/** State of one command; mutated by the socket handler, rendered in batches. */
interface Store {
  key: string
  state: CommandState
  output: string
  pending: string[]
  pendingLength: number
  exitCode: number | null
  reason: string | null
  errorCode: string | null
  startedAt: number
  finishedAt: number | null
  timer: ReturnType<typeof setTimeout> | null
}

const createStore = (key: string): Store => ({
  key,
  state: 'running',
  output: '',
  pending: [],
  pendingLength: 0,
  exitCode: null,
  reason: null,
  errorCode: null,
  startedAt: Date.now(),
  finishedAt: null,
  timer: null,
})

const isDone = (store: Store) => store.state === 'finished' || store.state === 'refused'

function mergePending(store: Store): void {
  if (!store.pending.length) return
  let output = store.output + store.pending.join('')
  store.pending = []
  store.pendingLength = 0
  if (output.length > MAX_OUTPUT) {
    let start = output.length - MAX_OUTPUT
    // Cut at a line break if one is near, so no escape sequence is split
    const newline = output.indexOf('\n', start)
    if (newline >= 0 && newline - start < 4096) start = newline + 1
    const first = output.charCodeAt(start)
    if (first >= 0xdc00 && first <= 0xdfff) start++
    output = output.slice(start)
  }
  store.output = output
}

function clearTimer(store: Store): void {
  if (store.timer) clearTimeout(store.timer)
  store.timer = null
}

export function useCommandResult(socket: WebSocket | null, machineId: string, commandId: string): CommandResult {
  const key = `${machineId}\n${commandId}`
  const [stored, setStore] = useState(() => createStore(key))
  // A new command starts from scratch, already in this render
  let store = stored
  if (stored.key !== key) {
    store = createStore(key)
    setStore(store)
  }
  const [, setVersion] = useState(0)
  const [connected, setConnected] = useState(() => socket?.readyState === WebSocket.OPEN)

  const flush = useCallback(() => {
    clearTimer(store)
    mergePending(store)
    setVersion((version) => version + 1)
  }, [store])

  useEffect(() => () => clearTimer(store), [store])

  useEffect(() => {
    const updateConnected = () => setConnected(socket?.readyState === WebSocket.OPEN)
    updateConnected()
    // The request to cancel may have been lost with the previous socket
    if (store.state === 'cancelling') store.state = 'running'
    if (!socket) return

    const finish = (state: 'finished' | 'refused') => {
      store.state = state
      store.finishedAt = Date.now()
      flush()
    }

    const handleMessage = (event: MessageEvent) => {
      let data: any
      try {
        data = JSON.parse(event.data)
      } catch {
        return // not for us
      }
      if (data?.commandId !== commandId || isDone(store)) return

      if (data.type === 'error') {
        store.errorCode = typeof data.code === 'string' ? data.code : 'unknown'
        if (data.requestType === 'cancel_command') {
          store.state = 'running'
          flush()
        } else {
          finish('refused')
        }
        return
      }
      if (data.machineId !== machineId) return

      if (data.type === 'command_output') {
        if (typeof data.output !== 'string' || !data.output) return
        store.pending.push(data.output)
        store.pendingLength += data.output.length
        if (store.pendingLength > MAX_OUTPUT) mergePending(store)
        // setTimeout rather than requestAnimationFrame: it also runs in background tabs
        store.timer ??= setTimeout(flush, store.output.length > LARGE_OUTPUT ? LARGE_FLUSH_MS : FLUSH_MS)
      } else if (data.type === 'command_completed') {
        store.exitCode = typeof data.exitCode === 'number' ? data.exitCode : null
        store.reason = typeof data.reason === 'string' ? data.reason : null
        store.errorCode = null
        finish('finished')
      }
    }

    socket.addEventListener('message', handleMessage)
    socket.addEventListener('open', updateConnected)
    socket.addEventListener('close', updateConnected)
    // Output that was still waiting when the socket changed
    if (store.pending.length) flush()
    return () => {
      socket.removeEventListener('message', handleMessage)
      socket.removeEventListener('open', updateConnected)
      socket.removeEventListener('close', updateConnected)
    }
  }, [socket, machineId, commandId, store, flush])

  const cancel = useCallback(() => {
    if (store.state !== 'running' || socket?.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ type: 'cancel_command', machineId, commandId }))
    store.state = 'cancelling'
    store.errorCode = null
    flush()
  }, [socket, machineId, commandId, store, flush])

  return {
    state: store.state,
    output: store.output,
    exitCode: store.exitCode,
    reason: store.reason,
    errorCode: store.errorCode,
    startedAt: store.startedAt,
    finishedAt: store.finishedAt,
    connected,
    cancel,
  }
}
