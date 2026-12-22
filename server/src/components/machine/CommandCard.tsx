'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import TextButton from '@/components/ui/TextButton'
import TextField from '@/components/ui/TextField'
import CommandOutput from '@/components/command/CommandOutput'
import { useCommandResult } from '@/components/command/useCommandResult'
import type { MachineCommands } from './useMachineCommands'

const SUGGESTIONS = {
  linux: ['uptime', 'df -h /', 'systemctl --failed'],
  windows: ['hostname', 'Get-Volume', 'Get-Service | Where Status -ne Running'],
}

const REASONS = new Set([
  'timeout', 'cancelled', 'agent_stopped', 'agent_restarted', 'agent_disconnected',
  'no_response', 'start_failed', 'signature', 'clock', 'format',
])

const ERROR_CODES = new Set([
  'agent_offline', 'agent_too_old', 'machine_key_missing', 'duplicate_command', 'dispatch_failed',
  'step_up_required', 'forbidden', 'not_found', 'overflow', 'no_packages', 'unsupported_packages',
])

interface Props {
  machineId: string
  hostname: string
  isWindows: boolean
  online: boolean
  /** Hidden instead of unmounted: the output of a run lives in this component */
  open: boolean
  onClose(): void
  commands: MachineCommands
}

export default function CommandCard({ machineId, hostname, isWindows, online, open, onClose, commands }: Props) {
  const t = useTranslations('machinePage.command')
  const tRun = useTranslations('remote.command')
  const tError = useTranslations('remote.error')
  const [command, setCommand] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { run, busy } = commands
  const result = useCommandResult(commands.socket, machineId, run?.commandId ?? '')

  useEffect(() => {
    // Not for an update that opened the card itself: phones would raise the keyboard
    if (open && !commands.running) input.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (command.trim() && online && !busy) void commands.execute(command)
  }

  const pending = result.state === 'running' || result.state === 'cancelling'
  let status = ''
  if (run) {
    if (result.state === 'refused') {
      const code = result.errorCode && ERROR_CODES.has(result.errorCode) ? result.errorCode : 'unknown'
      status = `${tRun('refused')}. ${tError(code)}`
    } else if (result.state === 'finished') {
      if (result.reason && REASONS.has(result.reason)) status = tRun(`reason.${result.reason}`)
      else if (result.exitCode === 0) status = t('succeeded')
      else status = tRun('failed', { code: result.exitCode ?? '?' })
    } else if (result.state === 'cancelling') status = tRun('cancelling')
    else status = run.kind === 'agent' ? tRun('agentUpdate') : tRun('running')
  }

  return (
    <div hidden={!open} className="mb-3.5">
      <Card title={t('title', { name: hostname })} aside={<TextButton onClick={onClose}>{t('close')}</TextButton>}>
        <form onSubmit={submit} className="grid gap-2 min-[600px]:grid-cols-[minmax(0,1fr)_auto] min-[600px]:items-end">
          <TextField
            ref={input}
            label={t('field')}
            hideLabel
            mono
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={command}
            onChange={(event) => setCommand(event.target.value)}
          />
          <Button type="submit" variant="primary" size="lg" disabled={!online || busy || !command.trim()}>
            {t('run')}
          </Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS[isWindows ? 'windows' : 'linux'].map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="min-h-11 rounded-control bg-up2 px-3 text-left font-mono text-side min-[600px]:min-h-9"
              onClick={() => {
                setCommand(suggestion)
                input.current?.focus()
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>

        {run && (
          <div className="mt-3.5">
            <p className="mb-2 break-all font-mono text-side text-mut">{run.label}</p>
            <div className="[&_div>div]:text-mut">
              <CommandOutput result={result} className="max-h-80 min-h-24 rounded-control bg-up2 p-3.5 text-code text-ink" />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-side text-mut">
                {status}
                {pending && !result.connected && <span className="block text-warn">{tRun('disconnected')}</span>}
              </p>
              {pending && run.kind !== 'agent' && (
                <Button onClick={result.cancel} disabled={result.state !== 'running' || !result.connected}>
                  {tRun('cancel')}
                </Button>
              )}
            </div>
          </div>
        )}

        <Link href="/bulk-management" className="mt-3 inline-flex min-h-11 items-center text-side underline underline-offset-4 min-[600px]:min-h-6">
          {t('many')}
        </Link>
      </Card>
    </div>
  )
}
