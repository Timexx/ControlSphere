'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { AlertTriangle, Database, Download, RefreshCw, Server, WifiOff } from 'lucide-react'
import { useStepUp } from '@/components/StepUpProvider'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import CodeBlock from '@/components/ui/CodeBlock'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { situationOf } from './update-progress'
import UpdateProgress from './UpdateProgress'
import { useServerUpdate, type StartError } from './useServerUpdate'

const REPOSITORY = 'https://github.com/Timexx/ControlSphere'
const ERRORS = ['step_up_required', 'unpublished', 'check_failed', 'read_only', 'offline'] as const

export default function ServerUpdate() {
  const t = useTranslations('serverUpdate')
  const format = useFormatter()
  const toast = useToast()
  const { confirm } = useStepUp()
  const update = useServerUpdate()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<StartError | null>(null)
  const { data, checking } = update

  if (update.progress && update.started) {
    return <UpdateProgress progress={update.progress} started={update.started} overdue={update.overdue} onClose={update.close} />
  }
  if (!data) {
    if (update.loadFailed) return <div className="mt-6"><ErrorState text={t('loadFailed')} onRetry={() => void update.load(true)} /></div>
    return (
      <div role="status" aria-label={t('loading')} className="mt-6 grid gap-3.5">
        <Skeleton className="h-20" />
        <Skeleton className="h-44" />
      </div>
    )
  }

  const situation = situationOf(data)
  const discard = situation === 'unpublished'
  const ago = format.relativeTime(new Date(data.checkedAt), new Date())
  const detail = situation === 'available' && data.aheadBy > 0 ? t('detail.changes', { count: data.aheadBy })
    : situation === 'available' || situation === 'current' ? t('detail.checked', { ago })
    : t(`detail.${situation}`)

  const start = async () => {
    const confirmed = await confirm({
      title: t('confirm.title'),
      facts: [
        ...(discard ? [{ icon: AlertTriangle, text: t('confirm.discard') }] : []),
        { icon: WifiOff, text: t('confirm.restart') },
        { icon: Server, text: t('confirm.agents') },
        { icon: Database, text: t('confirm.database') },
      ],
      confirmLabel: t(discard ? 'confirm.submitDiscard' : 'confirm.submit'),
      danger: discard,
      requireText: discard ? t('confirm.discardWord') : undefined,
    })
    if (!confirmed) return
    setError(null)
    setStarting(true)
    setError(await update.start(discard))
    setStarting(false)
  }

  const dismiss = async () => {
    if (await update.dismiss(data.latestSha)) toast(t('dismissed'))
    else toast(t('dismissFailed'), { tone: 'crit' })
  }

  const startButton = (
    <Button variant={discard ? 'secondary' : 'primary'} icon={Download} busy={starting} onClick={start}>
      {t(discard ? 'startAnyway' : 'start')}
    </Button>
  )
  const errorCode = error && (ERRORS.find((code) => code === error.code) ?? 'unknown')

  return (
    <>
      <PageHeading title={t(`title.${situation}`)} detail={detail} />

      <div className="mb-5 flex flex-wrap gap-2">
        {situation === 'available' && startButton}
        <Button icon={RefreshCw} busy={checking} onClick={() => void update.load(true)}>{t('checkNow')}</Button>
        {situation === 'available' && !data.dismissed && <Button variant="ghost" onClick={dismiss}>{t('dismiss')}</Button>}
      </div>

      <div role="alert" className="text-body text-crit empty:hidden">
        {errorCode && <p className="mb-3">{t(`errors.${errorCode}`)}</p>}
      </div>
      {error?.fixCommand && <div className="mb-3.5"><CodeBlock text={error.fixCommand} label={t('fixCommand')} /></div>}

      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {discard ? (
          <Card>
            <p className="mb-3 text-body">{t('unpublishedText')}</p>
            {startButton}
          </Card>
        ) : data.commits.length > 0 && (
          <Card title={t('changes')}>
            <RowList>
              {data.commits.map((commit) => (
                <div key={commit.sha} className="py-2.5">
                  <p className="text-body [overflow-wrap:anywhere]">{commit.message}</p>
                  <p className="text-side text-mut">
                    <a
                      href={`${REPOSITORY}/commit/${encodeURIComponent(commit.sha)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono underline underline-offset-4"
                    >
                      {commit.sha}
                    </a>
                    {', '}{format.dateTime(new Date(commit.date), { dateStyle: 'medium' })}
                  </p>
                </div>
              ))}
            </RowList>
            {data.aheadBy > data.commits.length && (
              <p className="mt-2 text-side text-mut">{t('more', { count: data.aheadBy - data.commits.length })}</p>
            )}
          </Card>
        )}
        <Card title={t('version')}>
          <dl className="grid gap-3 text-body">
            <Row label={t('running')} value={t('release', { version: data.currentVersion })} code={data.currentSha} />
            {data.latestSha !== data.currentSha && <Row label={t('latest')} code={data.latestSha} />}
            {data.lastLogPath && <Row label={t('logFile')} code={data.lastLogPath} />}
          </dl>
        </Card>
      </div>
    </>
  )
}

function Row({ label, value, code }: { label: string; value?: string; code: string }) {
  return (
    <div>
      <dt className="text-side text-mut">{label}</dt>
      <dd>
        {value}
        <span className="block font-mono text-code [overflow-wrap:anywhere]">{code}</span>
      </dd>
    </div>
  )
}
