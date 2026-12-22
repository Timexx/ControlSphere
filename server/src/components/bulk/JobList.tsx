'use client'

import { useState } from 'react'
import { History } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'
import { isActive } from './progress'
import StatusLabel from './StatusLabel'
import type { Job } from './types'

const FIRST = 8

interface Props {
  jobs: Job[] | null
  failed: boolean
  refreshing: boolean
  openId: string | null
  onReload(): void
  onOpen(id: string): void
  onAgain(id: string): void
  onAbort(id: string): void
  onDelete(id: string): void
}

export default function JobList({ jobs, failed, refreshing, openId, onReload, onOpen, onAgain, onAbort, onDelete }: Props) {
  const t = useTranslations('bulkManagement.jobs')
  const format = useFormatter()
  const [all, setAll] = useState(false)

  return (
    <Card
      title={t('title')}
      aside={<TextButton disabled={refreshing} onClick={onReload}>{refreshing ? t('refreshing') : t('refresh')}</TextButton>}
    >
      {failed && <ErrorState text={t('failed')} onRetry={onReload} />}
      {!jobs && !failed && (
        <div role="status" aria-label={t('refreshing')} className="grid gap-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      )}
      {jobs?.length === 0 && <EmptyState icon={History} title={t('emptyTitle')} text={t('emptyText')} />}
      {jobs && jobs.length > 0 && (
        <RowList>
          {(all ? jobs : jobs.slice(0, FIRST)).map((job) => {
            const name = job.name || t('unnamed')
            return (
              <div key={job.id} className="min-w-0 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    aria-current={job.id === openId || undefined}
                    onClick={() => onOpen(job.id)}
                    className="min-h-11 min-w-0 truncate rounded-[4px] text-left font-medium underline-offset-[3px] hover:underline aria-[current]:underline min-[600px]:min-h-6"
                  >
                    {name}
                  </button>
                  <StatusLabel status={job.status} />
                </div>
                <p className="truncate font-mono text-side text-mut">{job.command}</p>
                <p className="text-side tabular-nums text-mut">
                  {t('meta', {
                    date: format.dateTime(new Date(job.createdAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }),
                    count: job.totalTargets,
                    mode: t(job.mode === 'rolling' ? 'rolling' : 'parallel'),
                  })}
                </p>
                <div className="flex flex-wrap gap-x-4">
                  <TextButton aria-label={t('detailsOf', { name })} onClick={() => onOpen(job.id)}>{t('details')}</TextButton>
                  {isActive(job.status)
                    ? <TextButton aria-label={t('abortOf', { name })} onClick={() => onAbort(job.id)}>{t('abort')}</TextButton>
                    : <TextButton aria-label={t('againOf', { name })} onClick={() => onAgain(job.id)}>{t('again')}</TextButton>}
                  <TextButton aria-label={t('deleteOf', { name })} onClick={() => onDelete(job.id)}>{t('delete')}</TextButton>
                </div>
              </div>
            )
          })}
        </RowList>
      )}
      {jobs && jobs.length > FIRST && (
        <TextButton aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('less') : t('more', { count: jobs.length - FIRST })}</TextButton>
      )}
    </Card>
  )
}
