'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { CheckCircle, Loader2, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import CommandOutput from '@/components/command/CommandOutput'
import { useCommandResult } from '@/components/command/useCommandResult'

const REASONS = new Set([
  'timeout', 'cancelled', 'agent_stopped', 'agent_restarted', 'agent_disconnected',
  'no_response', 'start_failed', 'signature', 'clock', 'format',
])

const ERROR_CODES = new Set([
  'agent_offline', 'agent_too_old', 'machine_key_missing', 'duplicate_command', 'dispatch_failed',
  'step_up_required', 'forbidden', 'not_found', 'overflow', 'no_packages', 'unsupported_packages', 'unknown',
])

/** The server reports a failed agent update after 6 minutes; this covers a lost message. */
const AGENT_UPDATE_SILENT_MS = 7 * 60_000

function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

interface CommandLogDialogProps {
  command: string
  onClose: () => void
  socket: WebSocket | null
  machineId: string
  commandId: string
  kind?: 'command' | 'agentUpdate'
}

export default function CommandLogDialog({
  command,
  onClose,
  socket,
  machineId,
  commandId,
  kind = 'command',
}: CommandLogDialogProps) {
  const t = useTranslations('remote.command')
  const tError = useTranslations('remote.error')
  const result = useCommandResult(socket, machineId, commandId)
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [now, setNow] = useState(() => Date.now())

  const { state, exitCode, startedAt, finishedAt, connected } = result
  const ended = state === 'finished' || state === 'refused'
  const agentUpdate = kind === 'agentUpdate'

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    if (ended) return
    setNow(Date.now())
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [ended, startedAt])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const reason = result.reason && REASONS.has(result.reason) ? result.reason : null
  const errorText = result.errorCode
    ? tError(ERROR_CODES.has(result.errorCode) ? result.errorCode : 'unknown')
    : null
  const succeeded = state === 'finished' && exitCode === 0 && !reason
  const duration = formatDuration((finishedAt ?? now) - startedAt)
  const silent = agentUpdate && !ended && now - startedAt >= AGENT_UPDATE_SILENT_MS

  let statusText: string
  if (state === 'refused') statusText = t('refused')
  else if (state === 'finished') {
    if (succeeded) statusText = t('success')
    else statusText = reason ? t(`reason.${reason}`) : t('failed', { code: exitCode ?? '?' })
  } else if (agentUpdate) statusText = t('agentUpdate')
  else statusText = t(state === 'cancelling' ? 'cancelling' : 'running')

  const statusColor = !ended ? 'text-cyan-300' : succeeded ? 'text-emerald-300' : 'text-red-400'
  const StatusIcon = !ended ? Loader2 : succeeded ? CheckCircle : XCircle

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="rounded-xl border border-slate-800 bg-[#0d141b] shadow-lg max-w-4xl w-full max-h-[80vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-800">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-semibold text-white">{t('title')}</h2>
            <p className="text-sm text-slate-400 font-mono mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-all">
              {command}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(ended ? 'close' : 'closeRunning')}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-slate-400 hover:text-white" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-800 space-y-1">
          <div className="flex items-center justify-between gap-4">
            <div className={cn('flex items-center space-x-2', statusColor)}>
              <StatusIcon className={cn('h-5 w-5 shrink-0', !ended && 'animate-spin')} />
              <span aria-live="polite" className="font-medium">
                {statusText}
                {state === 'refused' && errorText && <span className="block font-normal">{errorText}</span>}
              </span>
            </div>
            <span className="shrink-0 text-sm text-slate-400 tabular-nums">{t('duration', { duration })}</span>
          </div>
          <div aria-live="polite" className="text-sm">
            {!ended && errorText && <p className="text-red-400">{errorText}</p>}
            {!ended && !connected && <p className="text-amber-300">{t('disconnected')}</p>}
            {silent && <p className="text-amber-300">{t('agentUpdateSilent')}</p>}
          </div>
        </div>

        <CommandOutput result={result} className="grow shrink basis-[400px] min-h-[8rem]" />

        <div className="p-6 border-t border-slate-800 flex flex-wrap justify-end gap-3">
          {!ended && !agentUpdate && (
            <button
              type="button"
              onClick={result.cancel}
              disabled={state !== 'running' || !connected}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('cancel')}
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-500 transition-colors"
          >
            {t(ended ? 'close' : 'closeRunning')}
          </button>
        </div>
      </div>
    </div>
  )
}
