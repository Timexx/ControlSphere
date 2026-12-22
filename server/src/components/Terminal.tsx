'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import type { TabStatus } from '@/components/terminal/TabStrip'
import UpdateBar from '@/components/terminal/UpdateBar'
import type { UpdateRun } from '@/components/terminal/update-run'
import type { Terminal as XTerm } from '@xterm/xterm'
import type { FitAddon } from '@xterm/addon-fit'
import { newRequestId } from '@/lib/request-id'

interface TerminalProps {
  tabId: string
  machineId: string
  socket: WebSocket | null
  /** Shows the output of this update instead of a shell. Without it a shell starts, in the same window. */
  update?: UpdateRun
  onStatus: (tabId: string, status: TabStatus) => void
  onCancelUpdate: () => void
  /** Go on with a shell after an update */
  onContinue: () => void
  /** Asks for the password again, resolves true once confirmed */
  onAuthorize: () => Promise<boolean>
}

type Phase = 'connecting' | 'connected' | 'waiting' | 'ended' | 'disconnected'

type Reason =
  | { type: 'exit'; key: string; exitCode?: number; error?: string }
  | { type: 'error'; code: string }
  | { type: 'noAnswer' }
  | { type: 'serverGone' }
  | { type: 'loadFailed' }

interface Status {
  phase: Phase
  reason?: Reason
}

interface Session {
  id: string
  socket: WebSocket
  machineId: string
}

const EXIT_REASONS = [
  'exited', 'closed', 'spawn_failed', 'idle', 'max_age', 'agent_offline', 'agent_restarted', 'access_revoked',
] as const

const ERROR_CODES = [
  'agent_offline', 'agent_too_old', 'machine_key_missing', 'duplicate_command', 'dispatch_failed',
  'step_up_required', 'forbidden', 'not_found', 'overflow', 'no_packages', 'unsupported_packages',
] as const

/** Errors on terminal_input/resize after which the session is unusable. */
const FATAL_SESSION_ERRORS = new Set(['not_found', 'forbidden', 'step_up_required'])

const ANSWER_TIMEOUT_MS = 15_000
const RESIZE_DEBOUNCE_MS = 100
const AUTH_REFRESH_MS = 5 * 60_000
const NOTICE_MS = 5_000

const PHASE_DOT = {
  connecting: 'warn',
  connected: 'ok',
  waiting: 'warn',
  ended: 'off',
  disconnected: 'crit',
} as const satisfies Record<Phase, string>

const updateTone = ({ state, exitCode }: UpdateRun): TabStatus['tone'] =>
  state === 'running' || state === 'cancelling' ? 'busy'
  : state === 'unknown' ? 'warn'
  : state === 'finished' && exitCode === 0 ? 'ok'
  : 'crit'

const THEME = {
  background: '#0b0c0e',
  foreground: '#d4d4d4',
  cursor: '#ffffff',
  black: '#000000',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  brightBlack: '#666666',
  brightRed: '#f14c4c',
  brightGreen: '#23d18b',
  brightYellow: '#f5f543',
  brightBlue: '#3b8eea',
  brightMagenta: '#d670d6',
  brightCyan: '#29b8db',
  brightWhite: '#e5e5e5',
}

const hasContent = ({ buffer: { active } }: XTerm) => active.cursorX > 0 || active.cursorY > 0

function send(socket: WebSocket, message: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

function sendClose(session: Session): void {
  send(session.socket, { type: 'terminal_close', machineId: session.machineId, sessionId: session.id })
}

/** The socket outlives this component; nobody else would close a shell that starts later. */
function closeWhenCreated(socket: WebSocket, machineId: string, requestId: string): void {
  const stop = () => {
    window.clearTimeout(timer)
    socket.removeEventListener('message', handle)
  }
  const handle = (event: MessageEvent) => {
    let message: any
    try {
      message = JSON.parse(event.data)
    } catch {
      return
    }
    if (message?.requestId !== requestId) return
    if (typeof message.sessionId === 'string') sendClose({ id: message.sessionId, socket, machineId })
    stop()
  }
  const timer = window.setTimeout(stop, 60_000)
  socket.addEventListener('message', handle)
}

export default function Terminal({
  tabId, machineId, socket, update, onStatus, onCancelUpdate, onContinue, onAuthorize,
}: TerminalProps) {
  const t = useTranslations('remote.terminal')
  const tError = useTranslations('remote.error')

  const [ready, setReady] = useState(false)
  const [socketOpen, setSocketOpen] = useState(false)
  const [status, setStatusState] = useState<Status>({ phase: 'connecting' })
  const [notice, setNotice] = useState<string | null>(null)
  const [authOffered, setAuthOffered] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<XTerm | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const socketRef = useRef(socket)
  const machineIdRef = useRef(machineId)
  const phaseRef = useRef<Phase>('connecting')
  const sessionRef = useRef<Session | null>(null)
  const requestRef = useRef<string | null>(null)
  const ownRequestsRef = useRef(new Set<string>())
  const attemptedRef = useRef(false)
  const answerTimerRef = useRef<number>()
  const sentSizeRef = useRef('')
  const lastRefreshRef = useRef(0)

  socketRef.current = socket
  machineIdRef.current = machineId

  const setStatus = useCallback((next: Status) => {
    phaseRef.current = next.phase
    setStatusState(next)
  }, [])

  /** Forget the pending request and close the current session, if any. */
  const drop = useCallback(() => {
    window.clearTimeout(answerTimerRef.current)
    requestRef.current = null
    const session = sessionRef.current
    sessionRef.current = null
    if (session) sendClose(session)
  }, [])

  const fail = useCallback((reason: Reason) => {
    drop()
    setAuthOffered(reason.type === 'error' && reason.code === 'step_up_required')
    setStatus({ phase: 'disconnected', reason })
  }, [drop, setStatus])

  /** Fit to the container and tell the shell if the size differs from what it knows. */
  const syncSize = useCallback(() => {
    const term = termRef.current
    if (!term) return
    try {
      fitRef.current?.fit()
    } catch {
      return
    }
    const session = sessionRef.current
    if (!session || phaseRef.current !== 'connected') return
    const size = `${term.cols}x${term.rows}`
    if (size === sentSizeRef.current) return
    sentSizeRef.current = size
    send(session.socket, {
      type: 'terminal_resize', machineId: session.machineId, sessionId: session.id,
      cols: term.cols, rows: term.rows,
    })
  }, [])

  const connect = useCallback(() => {
    const term = termRef.current
    const current = socketRef.current
    if (!term || current?.readyState !== WebSocket.OPEN) return
    drop()

    if (attemptedRef.current) {
      // Undo modes a full-screen program may have left behind, without clearing the content
      if (term.buffer.active.type === 'alternate') term.write('\x1b[?1049l')
      term.write('\x1b[!p\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?2004l\r\n\r\n')
    } else if (hasContent(term)) {
      term.write('\x1b[!p\r\n') // after an update
    }
    attemptedRef.current = true

    const requestId = newRequestId('term')
    ownRequestsRef.current.add(requestId)
    requestRef.current = requestId
    setNotice(null)
    setStatus({ phase: 'connecting' })
    send(current, { type: 'spawn_terminal', machineId: machineIdRef.current, requestId })
    answerTimerRef.current = window.setTimeout(() => fail({ type: 'noAnswer' }), ANSWER_TIMEOUT_MS)
  }, [drop, fail, setStatus])

  // The xterm instance lives as long as the component, across sockets and sessions
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let resizeTimer: number | undefined
    let cleanup = () => {}

    const load = async () => {
      const [{ Terminal: XTermClass }, { FitAddon: FitAddonClass }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ])
      if (disposed) return

      const term = new XTermClass({
        cursorBlink: true,
        cursorStyle: 'block',
        fontSize: 14,
        // xterm measures the characters itself and needs the resolved name
        fontFamily: `${getComputedStyle(document.documentElement).getPropertyValue('--font-geist-mono') || 'ui-monospace'}, Menlo, monospace`,
        scrollback: 10000,
        theme: THEME,
      })
      const fitAddon = new FitAddonClass()
      term.loadAddon(fitAddon)

      const scheduleResize = () => {
        window.clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(syncSize, RESIZE_DEBOUNCE_MS)
      }

      const sendInput = (data: string) => {
        const session = sessionRef.current
        if (!session || phaseRef.current !== 'connected') return
        send(session.socket, {
          type: 'terminal_input', machineId: session.machineId, sessionId: session.id, data,
        })
      }

      // Only real user input keeps the login alive, not replies xterm sends to programs
      const keepAlive = () => {
        if (phaseRef.current !== 'connected' || Date.now() - lastRefreshRef.current < AUTH_REFRESH_MS) return
        lastRefreshRef.current = Date.now()
        fetch('/api/auth/refresh', { method: 'POST' }).catch(() => {})
      }

      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null

      cleanup = () => {
        observer?.disconnect()
        window.removeEventListener('resize', scheduleResize)
        container.removeEventListener('keydown', keepAlive, true)
        container.removeEventListener('paste', keepAlive, true)
        window.clearTimeout(resizeTimer)
        termRef.current = null
        fitRef.current = null
        term.dispose()
      }

      term.open(container)
      termRef.current = term
      fitRef.current = fitAddon
      term.onData(sendInput)
      term.onBinary(sendInput)
      container.addEventListener('keydown', keepAlive, true)
      container.addEventListener('paste', keepAlive, true)
      window.addEventListener('resize', scheduleResize)
      observer?.observe(container)
      syncSize()
      // Character metrics are only accurate once the font is there
      document.fonts?.ready.then(() => {
        if (!disposed) scheduleResize()
      }).catch(() => {})
      setReady(true)
    }

    load().catch(() => {
      if (!disposed) fail({ type: 'loadFailed' })
    })

    return () => {
      disposed = true
      setReady(false)
      cleanup()
    }
  }, [syncSize, fail])

  useEffect(() => {
    const isLive = () => ['connecting', 'connected', 'waiting'].includes(phaseRef.current)
    setSocketOpen(socket?.readyState === WebSocket.OPEN)

    if (!socket || socket.readyState === WebSocket.CLOSING || socket.readyState === WebSocket.CLOSED) {
      if (isLive()) fail({ type: 'serverGone' })
      if (!socket) return
    }

    const handleOpen = () => setSocketOpen(true)
    const handleClose = () => {
      setSocketOpen(false)
      if (isLive()) fail({ type: 'serverGone' })
    }

    const handleMessage = (event: MessageEvent) => {
      let message: any
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (!message || typeof message !== 'object') return

      const session = sessionRef.current
      const ownSession = !!session && message.sessionId === session.id
      const ownRequest = !!requestRef.current && message.requestId === requestRef.current

      switch (message.type) {
        case 'terminal_session_created': {
          if (typeof message.sessionId !== 'string' || !ownRequestsRef.current.has(message.requestId)) return
          const created: Session = { id: message.sessionId, socket, machineId }
          if (!ownRequest) {
            sendClose(created) // answer to an attempt we have given up on
            return
          }
          window.clearTimeout(answerTimerRef.current)
          requestRef.current = null
          sessionRef.current = created
          sentSizeRef.current = ''
          setStatus({ phase: 'connected' })
          syncSize()
          termRef.current?.focus()
          return
        }
        case 'terminal_output':
          if (ownSession && typeof message.output === 'string') termRef.current?.write(message.output)
          return
        case 'terminal_status':
          if (!ownSession) return
          if (message.status === 'agent_offline') {
            setStatus({ phase: 'waiting' })
          } else if (message.status === 'connected') {
            sentSizeRef.current = '' // a resize may have been lost in between
            setStatus({ phase: 'connected' })
            syncSize()
          }
          return
        case 'terminal_exit':
          if (!ownSession) return
          sessionRef.current = null
          setAuthOffered(false)
          setStatus({
            phase: 'ended',
            reason: {
              type: 'exit',
              key: String(message.reason),
              exitCode: typeof message.exitCode === 'number' ? message.exitCode : undefined,
              error: typeof message.error === 'string' ? message.error : undefined,
            },
          })
          return
        case 'error': {
          const code = String(message.code)
          if (ownRequest) {
            fail({ type: 'error', code })
          } else if (ownSession && message.requestType !== 'terminal_close') {
            if (FATAL_SESSION_ERRORS.has(code)) fail({ type: 'error', code })
            // Otherwise the shell is still there, e.g. input was dropped
            else if (message.requestType === 'terminal_input') setNotice(code)
          }
        }
      }
    }

    socket.addEventListener('open', handleOpen)
    socket.addEventListener('close', handleClose)
    socket.addEventListener('message', handleMessage)
    return () => {
      socket.removeEventListener('open', handleOpen)
      socket.removeEventListener('close', handleClose)
      socket.removeEventListener('message', handleMessage)
      if (requestRef.current) closeWhenCreated(socket, machineId, requestRef.current)
      if (sessionRef.current || requestRef.current) fail({ type: 'serverGone' })
    }
  }, [socket, machineId, fail, setStatus, syncSize])

  const log = update?.log
  useEffect(() => {
    const term = termRef.current
    if (!ready || !term || !log) return
    if (hasContent(term)) term.write('\x1b[!p\r\n') // after an earlier update
    return log.attach((text) => term.write(text))
  }, [ready, log])

  // First session: as soon as both xterm and the socket are there. Later ones only on request.
  const isShell = !update
  useEffect(() => {
    if (ready && isShell && !attemptedRef.current) connect()
  }, [ready, isShell, socket, socketOpen, connect])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [notice])

  const errorText = (code: string) => {
    const known = ERROR_CODES.find((c) => c === code)
    return tError(known ?? 'unknown')
  }

  const reasonText = (reason: Reason) => {
    switch (reason.type) {
      case 'exit': {
        const known = EXIT_REASONS.find((r) => r === reason.key)
        return known ? t(`exit.${known}`) : tError('unknown')
      }
      case 'error':
        return errorText(reason.code)
      default:
        return t(reason.type)
    }
  }

  const { phase, reason } = status
  const stopped = phase === 'ended' || phase === 'disconnected'
  const loadFailed = reason?.type === 'loadFailed'

  const tone = update ? updateTone(update) : PHASE_DOT[phase]
  const statusText = update ? t(`update.${tone === 'busy' ? 'running' : tone === 'ok' ? 'done' : tone === 'warn' ? 'unknown' : 'failed'}`) : t(phase)
  useEffect(() => onStatus(tabId, { tone, text: statusText }), [onStatus, tabId, tone, statusText])

  const hint = update ? null
    : notice ? errorText(notice)
    : phase === 'connecting' || phase === 'waiting' ? t(phase)
    : null

  const signIn = async () => {
    if (!(await onAuthorize())) return
    setAuthOffered(false)
    connect()
  }

  return (
    <>
      <div className="relative min-h-0 flex-1 px-4 py-3">
        <div ref={containerRef} className="h-full w-full" />
        <p
          role="status"
          className="pointer-events-none absolute bottom-3 right-4 max-w-[calc(100%-32px)] rounded-control bg-up2 px-3 py-1.5 text-side text-ink empty:hidden"
        >
          {hint}
        </p>
      </div>

      {update && !loadFailed && (
        <UpdateBar run={update} connected={socketOpen} errorText={errorText} onCancel={onCancelUpdate} onContinue={onContinue} />
      )}
      {(isShell || loadFailed) && stopped && reason && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-t border-edge bg-up px-[18px] py-3">
          <div className="min-w-0 text-body">
            <p>
              {reasonText(reason)}
              {reason.type === 'exit' && reason.exitCode !== undefined && (
                <span className="ml-2 text-mut">{t('exitCode', { code: reason.exitCode })}</span>
              )}
            </p>
            {reason.type === 'exit' && reason.error && (
              <p className="break-words font-mono text-code text-mut">{reason.error}</p>
            )}
            {!socketOpen && reason.type !== 'serverGone' && !loadFailed && <p>{t('serverGone')}</p>}
          </div>
          {!loadFailed && (authOffered
            ? <Button disabled={!socketOpen} onClick={signIn}>{t('signInAgain')}</Button>
            : <Button disabled={!socketOpen || !ready} onClick={connect}>{t('reconnect')}</Button>)}
        </div>
      )}
    </>
  )
}
