'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle2, Mail, RefreshCw } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import Disclosure from '@/components/ui/Disclosure'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import IconButton from '@/components/ui/IconButton'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import { isEventKey } from './form'
import type { MailLog } from './summary'

type Props = { logs: MailLog[] | null; failed: boolean; onReload(): void }

export default function HistoryCard({ logs, failed, onReload }: Props) {
  const t = useTranslations('notifications')
  const format = useFormatter()
  const [open, setOpen] = useState<string | null>(null)

  const eventName = (event: string) => {
    if (isEventKey(event)) return t(`events.items.${event}`)
    if (event === 'test') return t('history.test')
    return event === 'digest' ? t('history.digest') : event
  }

  return (
    <Card
      title={t('history.title')}
      note={t('history.note')}
      aside={<IconButton label={t('history.reload')} icon={RefreshCw} onClick={onReload} />}
    >
      {failed && <ErrorState text={t('history.error')} onRetry={onReload} />}
      {!logs && !failed && <Skeleton className="h-24" />}
      {logs?.length === 0 && <EmptyState icon={Mail} title={t('history.empty')} />}
      {logs && logs.length > 0 && (
        <RowList>
          {logs.map((log) => {
            const Icon = log.status === 'sent' ? CheckCircle2 : AlertCircle
            return (
              <Disclosure
                key={log.id}
                head={<b className="min-w-0 truncate font-medium">{eventName(log.event)}</b>}
                aside={
                  <span className="flex items-center gap-1.5">
                    <Icon size={16} className={log.status === 'sent' ? 'text-ok' : 'text-crit'} aria-hidden />
                    {t(`history.status.${log.status}`)}
                  </span>
                }
                below={
                  <span className="block text-side tabular-nums text-mut">
                    {format.dateTime(new Date(log.createdAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}
                  </span>
                }
                open={open === log.id}
                onToggle={() => setOpen(open === log.id ? null : log.id)}
              >
                <p className="min-w-0 break-words">{log.subject}</p>
                <p className="min-w-0 break-words text-side text-mut">{t('history.to', { list: log.recipients })}</p>
                {log.error && (
                  <pre className="w-full whitespace-pre-wrap break-words rounded-control bg-up2 px-3.5 py-3 font-mono text-[13px]">{log.error}</pre>
                )}
              </Disclosure>
            )
          })}
        </RowList>
      )}
    </Card>
  )
}
