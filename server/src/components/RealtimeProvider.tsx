'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

const RETRY_DELAYS_MS = [1000, 2000, 5000, 10_000, 30_000]
/** Agents report every few seconds, so a longer silence means a dead connection. */
const SILENT_MS = 60_000

export interface RealtimeMessage {
  type: string
  [key: string]: any
}

interface Listener {
  onMessage: (message: RealtimeMessage) => void
  onReconnect: () => void
}

interface Realtime {
  /** For components that talk to the server themselves, e.g. the terminal. */
  socket: WebSocket | null
  connected: boolean
  subscribe: (listener: Listener) => () => void
}

const RealtimeContext = createContext<Realtime | null>(null)

/** The one WebSocket of this tab. It outlives page changes and reconnects by itself. */
export default function RealtimeProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<WebSocket | null>(null)
  const [connected, setConnected] = useState(false)
  const listeners = useRef(new Set<Listener>())

  useEffect(() => {
    const url = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/web`
    let current: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let lastMessage = 0
    let active = true

    const detach = () => {
      if (!current) return
      current.onopen = current.onmessage = current.onclose = null
      current.close()
      current = null
    }

    const retry = () => {
      clearTimeout(timer)
      timer = setTimeout(connect, RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)])
      attempt += 1
    }

    const lost = () => {
      detach()
      setSocket(null)
      setConnected(false)
      retry()
    }

    const connect = async () => {
      timer = undefined
      if (attempt > 0) {
        // The browser does not say why a connection was refused
        const session = await fetch('/api/auth/session-time', { cache: 'no-store' }).catch(() => null)
        if (!active) return
        if (session?.status === 401) {
          window.location.href = '/login'
          return
        }
        if (!session?.ok) {
          retry()
          return
        }
      }

      const ws = new WebSocket(url)
      current = ws
      ws.onopen = () => {
        const reconnected = attempt > 0
        attempt = 0
        lastMessage = Date.now()
        setConnected(true)
        // Events were missed in the meantime
        if (reconnected) listeners.current.forEach((listener) => listener.onReconnect())
      }
      ws.onmessage = (event) => {
        lastMessage = Date.now()
        let message: RealtimeMessage
        try {
          message = JSON.parse(event.data)
        } catch {
          return
        }
        if (typeof message?.type !== 'string') return
        listeners.current.forEach((listener) => {
          try {
            listener.onMessage(message)
          } catch (error) {
            console.error(`Failed to handle ${message.type}:`, error)
          }
        })
      }
      ws.onclose = lost
      setSocket(ws)
    }

    // After standby or in a new network the browser may not notice the dead connection
    const wake = () => {
      if (document.visibilityState !== 'visible') return
      if (timer !== undefined) {
        clearTimeout(timer)
        void connect()
      } else if (current?.readyState === WebSocket.OPEN && Date.now() - lastMessage > SILENT_MS) {
        lost()
      }
    }

    // Not at once: strict mode mounts twice in development
    timer = setTimeout(connect, 0)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)

    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      detach()
    }
  }, [])

  const value = useMemo<Realtime>(() => ({
    socket,
    connected,
    subscribe: (listener) => {
      listeners.current.add(listener)
      return () => {
        listeners.current.delete(listener)
      }
    },
  }), [socket, connected])

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime(): Realtime {
  const realtime = useContext(RealtimeContext)
  if (!realtime) throw new Error('useRealtime needs a RealtimeProvider')
  return realtime
}

/** Live messages for the mounted component; the callbacks may change on every render. */
export function useRealtimeMessages(onMessage: Listener['onMessage'], onReconnect?: () => void): void {
  const { subscribe } = useRealtime()
  const latest = useRef({ onMessage, onReconnect })
  useEffect(() => {
    latest.current = { onMessage, onReconnect }
  })
  useEffect(() => subscribe({
    onMessage: (message) => latest.current.onMessage(message),
    onReconnect: () => latest.current.onReconnect?.(),
    // subscribe always adds to the same set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [])
}
