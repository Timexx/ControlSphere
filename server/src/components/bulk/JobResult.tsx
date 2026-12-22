'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import CommandOutput from '@/components/command/CommandOutput'
import type { CommandResult } from '@/components/command/useCommandResult'
import Card from '@/components/ui/Card'
import Disclosure from '@/components/ui/Disclosure'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'
import { errorKey, isActive } from './progress'
import StatusLabel from './StatusLabel'
import type { Execution, JobDetail } from './types'

const asResult = (execution: Execution): CommandResult => ({
  state: isActive(execution.status) ? 'running' : 'finished',
  output: execution.output ?? '',
  exitCode: execution.exitCode ?? null,
  reason: null,
  errorCode: null,
  startedAt: 0,
  finishedAt: null,
  connected: true,
  cancel: () => {},
})

interface Props {
  job: JobDetail | null
  failed: boolean
  onRetry(): void
  onAgain(id: string): void
  onAbort(id: string): void
  onDelete(id: string): void
  onClose(): void
}

export default function JobResult({ job, failed, onRetry, onAgain, onAbort, onDelete, onClose }: Props) {
  const t = useTranslations('bulkManagement.result')
  const format = useFormatter()
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())

  const errorText = (error: string) => {
    const known = errorKey(error)
    return known ? t(`errors.${known.key}`, { code: known.code ?? '' }) : error
  }

  const toggle = (id: string) => setToggled((old) => {
    const next = new Set(old)
    if (!next.delete(id)) next.add(id)
    return next
  })

  return (
    <Card title={t('title')} aside={<TextButton onClick={onClose}>{t('close')}</TextButton>}>
      {failed && <ErrorState text={t('failed')} onRetry={onRetry} />}
      {!job && !failed && (
        <div role="status" aria-label={t('loading')} className="grid gap-2">
          <Skeleton className="h-11" />
          <Skeleton className="h-24" />
        </div>
      )}
      {job && (
        <>
          <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-all font-mono text-side">{job.command}</p>
          <p className="mt-1 text-side text-mut">
            {t(job.mode === 'rolling' ? 'rolling' : 'parallel')}
            {', '}
            {format.dateTime(new Date(job.createdAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            {isActive(job.status)
              ? <TextButton onClick={() => onAbort(job.id)}>{t('abort')}</TextButton>
              : <TextButton onClick={() => onAgain(job.id)}>{t('again')}</TextButton>}
            <TextButton onClick={() => onDelete(job.id)}>{t('delete')}</TextButton>
          </div>
          {job.executions.length === 0 ? (
            <p className="mt-3 text-side text-mut">{t('noMachines')}</p>
          ) : (
            <RowList>
              {job.executions.map((execution) => {
                const open = toggled.has(execution.id) !== (job.executions.length === 1)
                return (
                  <Disclosure
                    key={execution.id}
                    open={open}
                    onToggle={() => toggle(execution.id)}
                    head={<b className="min-w-0 break-all font-medium">{execution.machine?.hostname ?? execution.machineId}</b>}
                    aside={<StatusLabel status={execution.status} />}
                    below={execution.error
                      ? <span className="block break-words text-side text-mut">{errorText(execution.error)}</span>
                      : undefined}
                  >
                    {execution.machine?.ip && <p className="text-side tabular-nums text-mut">{execution.machine.ip}</p>}
                    <div className="w-full min-w-0 [&_div>div]:text-mut">
                      <CommandOutput
                        result={asResult(execution)}
                        className="max-h-80 min-h-16 rounded-control bg-up2 p-3.5 text-code text-ink"
                        emptyHint={isActive(execution.status) ? t('waiting') : t('noOutput')}
                      />
                    </div>
                  </Disclosure>
                )
              })}
            </RowList>
          )}
        </>
      )}
    </Card>
  )
}
