'use client'

import { useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Check, Circle, Loader2 } from 'lucide-react'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import CodeBlock from '@/components/ui/CodeBlock'
import PageHeading from '@/components/ui/PageHeading'
import { cn } from '@/lib/utils'
import { UPDATE_STEPS, type Progress, type Started } from './update-progress'

const FAILURES = ['fetch_failed', 'local_changes', 'diverged', 'build_failed', 'rolled_back', 'down'] as const

function useMinutes(since: number): string {
  const format = useFormatter()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  return format.number(Math.max(1, Math.round((now - since) / 60_000)), { style: 'unit', unit: 'minute', unitDisplay: 'long' })
}

export default function UpdateProgress({ progress, started, overdue, onClose }: {
  progress: Progress
  started: Started
  overdue: boolean
  onClose(): void
}) {
  const t = useTranslations('serverUpdate')
  const duration = useMinutes(started.at)

  if (progress.state === 'done') {
    return (
      <>
        <PageHeading title={t('title.done')} detail={t('detail.done')} />
        <Button variant="primary" onClick={() => window.location.reload()}>{t('reload')}</Button>
      </>
    )
  }
  if (progress.state === 'failed') {
    const code = FAILURES.find((known) => known === progress.code) ?? 'unknown'
    return (
      <>
        <PageHeading title={t('title.stopped')} />
        <Card>
          <p className="mb-3 text-body">{t(`failures.${code}`)}</p>
          {progress.detail && <CodeBlock text={progress.detail} label={t('technical')} />}
          <Button className="mt-3" onClick={onClose}>{t('close')}</Button>
        </Card>
      </>
    )
  }

  const current = UPDATE_STEPS.indexOf(progress.step)
  return (
    <>
      <PageHeading title={t('title.running')} detail={t('detail.running', { duration })} />
      <Card title={t('steps.title')}>
        <ol className="grid gap-1">
          {UPDATE_STEPS.map((step, index) => {
            const state = index < current ? 'done' : index === current ? 'current' : 'waiting'
            const Icon = state === 'done' ? Check : state === 'current' ? Loader2 : Circle
            return (
              <li key={step} aria-current={state === 'current' ? 'step' : undefined} className="flex min-h-11 items-center gap-3 text-body">
                <Icon
                  aria-hidden
                  size={18}
                  className={cn('flex-none', state === 'done' ? 'text-ok' : 'text-mut', state === 'current' && 'animate-spin motion-reduce:animate-none')}
                />
                <span className={cn('flex-1', state === 'waiting' && 'text-mut')}>{t(`steps.${step}`)}</span>
                <span className="text-side text-mut">{t(`steps.${state}`)}</span>
              </li>
            )
          })}
        </ol>
        <p role="status" className="mt-2 text-side text-mut empty:hidden">
          {overdue ? t('overdue') : progress.reachable ? null : t('unreachable')}
        </p>
        {overdue && <Button className="mt-3" onClick={onClose}>{t('close')}</Button>}
      </Card>
    </>
  )
}
