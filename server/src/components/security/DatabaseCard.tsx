'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { RefreshCw, Search } from 'lucide-react'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import ErrorState from '@/components/ui/ErrorState'
import TextButton from '@/components/ui/TextButton'
import CveDialog from './CveDialog'
import CveInfoDialog from './CveInfoDialog'
import { useCveState } from './useCveState'

export default function DatabaseCard({ isAdmin, onSynced }: { isAdmin: boolean; onSynced(): void }) {
  const t = useTranslations('security.database')
  const format = useFormatter()
  const [listOpen, setListOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [syncs, setSyncs] = useState(0)
  const { state, failed, starting, start, retry } = useCveState(() => {
    setSyncs((n) => n + 1)
    onSynced()
  })
  const syncing = state?.status === 'syncing'
  const progress = syncing ? state.progress : null

  return (
    <Card title={t('title')}>
      {failed && <ErrorState text={t('stateFailed')} onRetry={() => void retry()} />}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1 text-[14.5px]">
        <dt className="text-mut">{t('lastSync')}</dt>
        <dd className="text-right">
          {state?.lastSync ? format.relativeTime(new Date(state.lastSync), new Date()) : t('unknown')}
        </dd>
        <dt className="text-mut">{t('entries')}</dt>
        <dd className="text-right tabular-nums">
          {state?.totalCves != null ? format.number(state.totalCves) : t('unknown')}
        </dd>
      </dl>
      {syncing && (
        <div className="mt-3 grid gap-1.5">
          <p role="status" className="text-side">{t('running')}</p>
          {progress && progress.total > 0 && (
            <>
              <div
                role="progressbar"
                aria-label={t('running')}
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.done}
                className="h-[5px] overflow-hidden rounded-[3px] bg-up2"
              >
                <div className="h-full bg-ink" style={{ width: `${Math.min(100, (progress.done / progress.total) * 100)}%` }} />
              </div>
              <p className="text-side tabular-nums text-mut">
                {t('progress', { done: progress.done, total: progress.total })}
              </p>
            </>
          )}
        </div>
      )}
      {state?.error && (
        <p className="mt-3 text-side text-crit [overflow-wrap:anywhere]">{t('lastError', { error: state.error })}</p>
      )}
      <p className="mt-3 text-side text-mut">{t(isAdmin ? 'automatic' : 'automaticOnly')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {isAdmin && (
          <Button icon={RefreshCw} busy={starting} disabled={syncing} onClick={() => void start()} className="flex-1 page-md:flex-none">
            {t('start')}
          </Button>
        )}
        <Button icon={Search} onClick={() => setListOpen(true)} className="flex-1 page-md:flex-none">
          {t('showList')}
        </Button>
      </div>
      <TextButton className="mt-1.5" onClick={() => setInfoOpen(true)}>{t('how')}</TextButton>

      <CveDialog open={listOpen} onClose={() => setListOpen(false)} version={syncs} />
      <CveInfoDialog open={infoOpen} onClose={() => setInfoOpen(false)} />
    </Card>
  )
}
