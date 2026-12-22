'use client'

import { forwardRef, type FormEvent } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import TextButton from '@/components/ui/TextButton'
import { criticalReason } from '@/lib/critical-commands'
import { PACKAGE_UPDATE_TIMEOUT_SECONDS, buildPackageUpdate } from '@/lib/package-update'
import { cn } from '@/lib/utils'
import { fieldErrors, usesSelection, type FormState } from './form'
import { families } from './selection'
import StrategyFields from './StrategyFields'
import TargetPicker from './TargetPicker'
import type { Job, Machine } from './types'
import { useStartJob } from './useStartJob'

const SUGGESTIONS = {
  linux: ['uptime', 'df -h /', 'systemctl --failed'],
  windows: ['hostname', 'Get-Volume', 'Get-Service | Where Status -ne Running'],
}

const updateCommand = (manager: string) => buildPackageUpdate([{ name: 'all', manager }], true) ?? ''

interface Props {
  machines: Machine[]
  form: FormState
  onForm(patch: Partial<FormState>): void
  chosen: ReadonlySet<string>
  selected: Machine[]
  onChosen(chosen: Set<string>): void
  /** The job this form was filled from */
  source: Job | null
  onDropSource(): void
  onStarted(jobId: string): void
}

const CommandForm = forwardRef<HTMLTextAreaElement, Props>(function CommandForm(
  { machines, form, onForm, chosen, selected, onChosen, source, onDropSource, onStarted },
  ref,
) {
  const t = useTranslations('bulkManagement.form')
  const { busy, error, dry, dryRun, start } = useStartJob({ form, source, selected, onStarted })
  const errors = fieldErrors(form)
  const bySelection = usesSelection(source)
  const { windows, linux } = families(selected)
  const windowsOnly = windows && !linux
  const reason = criticalReason(form.command)
  const count = selected.length
  const ready = form.command.trim() !== '' && (!bySelection || count > 0) && Object.keys(errors).length === 0

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) void start()
  }

  const chips = [
    ...SUGGESTIONS[windowsOnly ? 'windows' : 'linux'].map((command) => ({ label: command, command, patch: {} })),
    {
      label: windowsOnly ? t('updatesWinget') : t('updatesApt'),
      command: updateCommand(windowsOnly ? 'winget' : 'apt'),
      // The default limit would cut off a long installation
      patch: { timeoutMinutes: String(PACKAGE_UPDATE_TIMEOUT_SECONDS / 60) },
    },
    { label: t('restart'), command: 'reboot', patch: {} },
  ]

  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid min-w-0 gap-5">
        {source && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-up2 px-3.5 py-2 text-side">
            <span className="min-w-0 break-words">
              {t('takenFrom', { name: source.name || source.command })}
              {!bySelection && <span className="block text-mut">{t('takenTargets')}</span>}
            </span>
            <TextButton onClick={onDropSource}>{t('drop')}</TextButton>
          </div>
        )}
        <div className="min-w-0">
          <label htmlFor="bulk-command" className="mb-[7px] block text-[14px] font-medium">{t('command')}</label>
          <textarea
            id="bulk-command"
            ref={ref}
            rows={3}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={form.command}
            onChange={(event) => onForm({ command: event.target.value })}
            className="block w-full resize-y rounded-control bg-up2 px-3.5 py-3 font-mono text-[15px] text-ink"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => onForm({ command: chip.command, ...chip.patch })}
                className={cn(
                  'min-h-11 rounded-[9px] bg-up2 px-3 text-left text-[13.5px] min-[600px]:min-h-[38px]',
                  chip.label === chip.command && 'font-mono',
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <TargetPicker machines={machines} chosen={chosen} selectedCount={count} onChange={onChosen} />
        <StrategyFields form={form} errors={errors} onChange={onForm} />

        {bySelection && windows && linux && (
          <p className="flex gap-2.5 text-side text-warn">
            <AlertTriangle size={18} aria-hidden className="flex-none" />
            {t('mixed')}
          </p>
        )}
        {reason && (
          <p className="flex gap-2.5 text-side text-warn">
            <AlertTriangle size={18} aria-hidden className="flex-none" />
            {t(`critical.${reason}`)}
          </p>
        )}

        <div>
          <div className="grid gap-2 page-md:grid-cols-[auto_minmax(0,1fr)]">
            <Button size="lg" busy={busy === 'dry'} disabled={!ready || busy !== null} onClick={() => void dryRun()}>
              {t('dryRun')}
            </Button>
            <Button size="lg" type="submit" variant="primary" busy={busy === 'start'} disabled={!ready || busy !== null}>
              {!bySelection ? t('runGroup') : count ? t('run', { count }) : t('choose')}
            </Button>
          </div>
          <p role="status" className="mt-2 text-side text-mut empty:hidden">
            {dry && t('dryResult', { total: dry.total, offline: dry.offline })}
          </p>
          <p role="alert" className="mt-2 break-words text-side text-crit empty:hidden">
            {error && `${t('notStarted')} ${error}`}
          </p>
        </div>
      </form>
    </Card>
  )
})

export default CommandForm
