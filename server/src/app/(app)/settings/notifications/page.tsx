'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import EventsCard from '@/components/settings/notifications/EventsCard'
import HistoryCard from '@/components/settings/notifications/HistoryCard'
import MailServerCard from '@/components/settings/notifications/MailServerCard'
import NotificationHeading from '@/components/settings/notifications/NotificationHeading'
import RecipientsCard from '@/components/settings/notifications/RecipientsCard'
import ReportCard from '@/components/settings/notifications/ReportCard'
import SaveBar from '@/components/settings/notifications/SaveBar'
import { isDirty } from '@/components/settings/notifications/form'
import { serverState, type MailLog } from '@/components/settings/notifications/summary'
import { useLeaveGuard } from '@/components/settings/notifications/useLeaveGuard'
import { useNotificationSettings } from '@/components/settings/notifications/useNotificationSettings'
import { saveErrors, SERVER_FIELDS, testErrors, type Errors } from '@/components/settings/notifications/validate'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useLoad } from '@/hooks/useLoad'
import { HttpError } from '@/lib/request'

export default function NotificationsPage() {
  const t = useTranslations('notifications')
  const toast = useToast()
  const { state, failed, saving, change, discard, save, retry } = useNotificationSettings()
  const [logVersion, setLogVersion] = useState(0)
  const history = useLoad<{ logs: MailLog[] }>('/api/notification-logs', logVersion)
  const logs = history.data?.logs ?? null
  // Which action last found mistakes; the messages then follow the typing
  const [checked, setChecked] = useState<'save' | 'test' | null>(null)
  const [saveProblem, setSaveProblem] = useState<string | null>(null)
  const [serverOpen, setServerOpen] = useState<boolean | null>(null)

  const server = state ? serverState(state.saved, logs) : null
  const settled = logs !== null || history.failed
  useEffect(() => {
    // Decided once: saving must not fold the section away under the user
    if (serverOpen === null && server && settled) setServerOpen(server !== 'ready')
  }, [serverOpen, server, settled])

  const dirty = state ? isDirty(state.draft, state.saved) : false
  useLeaveGuard(dirty, t('bar.leave'))

  if (!state || !server) {
    return (
      <div className="mt-6">
        {failed === 'forbidden' && <ErrorState text={t('adminOnly')} />}
        {failed === 'load' && <ErrorState text={t('loadFailed')} onRetry={retry} />}
        {!failed && (
          <div role="status" className="grid gap-3.5">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-48" />
            <Skeleton className="h-64" />
          </div>
        )}
      </div>
    )
  }

  const { draft, saved, stored } = state
  const errors: Errors = checked === 'save' ? saveErrors(draft) : checked === 'test' ? testErrors(draft) : {}
  const reveal = (found: Errors) => {
    if (SERVER_FIELDS.some((field) => found[field])) setServerOpen(true)
  }

  const submit = async () => {
    setSaveProblem(null)
    const found = saveErrors(draft)
    if (Object.keys(found).length > 0) {
      setChecked('save')
      setSaveProblem(t('bar.invalid'))
      reveal(found)
      return
    }
    try {
      if (!(await save())) return
      setChecked(null)
      toast(t('bar.saved'), { tone: 'ok' })
    } catch (error) {
      const detail = error instanceof HttpError ? error.code : null
      setSaveProblem(detail ? t('bar.failedWith', { detail }) : t('bar.failed'))
    }
  }

  return (
    <>
      <NotificationHeading saved={saved} server={server} />
      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3.5">
          <RecipientsCard
            form={draft}
            stored={stored}
            errors={errors}
            onChange={change}
            onInvalid={(found) => {
              setChecked('test')
              reveal(found)
            }}
            onTested={() => setLogVersion((n) => n + 1)}
          />
          <EventsCard form={draft} onChange={change} />
        </div>
        <div className="grid min-w-0 gap-3.5">
          <ReportCard form={draft} errors={errors} onChange={change} />
          <MailServerCard
            form={draft}
            stored={stored}
            state={server}
            errors={errors}
            open={serverOpen ?? false}
            onToggle={() => setServerOpen(!(serverOpen ?? false))}
            onChange={change}
          />
          <HistoryCard logs={logs} failed={history.failed} onReload={() => setLogVersion((n) => n + 1)} />
        </div>
      </div>
      {dirty && (
        <SaveBar
          saving={saving}
          problem={saveProblem}
          onSave={submit}
          onDiscard={() => {
            discard()
            setChecked(null)
            setSaveProblem(null)
          }}
        />
      )}
    </>
  )
}
