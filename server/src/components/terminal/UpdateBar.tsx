'use client'

import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import type { UpdateRun } from './update-run'

const REASONS = [
  'timeout', 'cancelled', 'agent_stopped', 'agent_restarted', 'agent_disconnected',
  'no_response', 'start_failed', 'signature', 'clock', 'format',
] as const

/** State of an update below its output, and what can be done next. */
export default function UpdateBar({ run, connected, errorText, onCancel, onContinue }: {
  run: UpdateRun
  connected: boolean
  errorText(code: string): string
  onCancel(): void
  onContinue(): void
}) {
  const t = useTranslations('terminalDock')
  const tRun = useTranslations('remote.command')
  const { state, exitCode, reason, errorCode, label } = run
  const running = state === 'running' || state === 'cancelling'

  const text = () => {
    switch (state) {
      case 'running': return t('updateRunning', { label })
      case 'cancelling': return tRun('cancelling')
      case 'unknown': return t('updateUnknown')
      case 'refused': return `${tRun('refused')}. ${errorText(errorCode ?? 'unknown')}`
      case 'finished': {
        const known = REASONS.find((r) => r === reason)
        if (known) return tRun(`reason.${known}`)
        return exitCode === 0 ? t('updateSucceeded', { label }) : tRun('failed', { code: exitCode ?? '?' })
      }
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-t border-edge bg-up px-[18px] py-2.5">
      <p role="status" className="min-w-0 flex-1 text-side [overflow-wrap:anywhere]">
        {text()}
        {state === 'running' && <span className="max-[599px]:hidden"> {t('updateSafe')}</span>}
        {running && errorCode && <span className="ml-2 text-warn">{errorText(errorCode)}</span>}
        {running && !connected && <span className="block text-warn">{tRun('disconnected')}</span>}
      </p>
      {running
        ? <Button onClick={onCancel} disabled={state !== 'running' || !connected}>{tRun('cancel')}</Button>
        : <Button onClick={onContinue} disabled={!connected}>{t('continue')}</Button>}
    </div>
  )
}
