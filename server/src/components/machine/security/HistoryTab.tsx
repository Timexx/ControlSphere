'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { AlertTriangle, History, Info, XCircle } from 'lucide-react'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import { KNOWN_ACTIONS, readDetails } from './history-entry'
import { useLoad } from '@/hooks/useLoad'

interface AuditLog {
  id: string
  action: string
  severity: string
  details: string | null
  createdAt: string
}

export default function HistoryTab({ machineId, version }: { machineId: string; version: number }) {
  const t = useTranslations('machineSecurity.history')
  const tShared = useTranslations('machineSecurity')
  const format = useFormatter()
  const { data, failed, retry } = useLoad<{ auditLogs?: AuditLog[] }>(`/api/vms/${machineId}/security`, version)

  if (!data) {
    if (failed) return <ErrorState text={tShared('loadFailed')} onRetry={retry} />
    return (
      <div className="grid gap-2 py-3">
        <Skeleton className="w-3/4" />
        <Skeleton className="w-1/2" />
        <span role="status" className="sr-only">{tShared('loading')}</span>
      </div>
    )
  }

  const logs = [...(data.auditLogs ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (logs.length === 0) return <EmptyState icon={History} title={t('empty')} />

  return (
    <RowList>
      {logs.map((log) => {
        const { user, command, raw } = readDetails(log.details)
        const Icon = log.severity === 'critical' ? XCircle : log.severity === 'warn' ? AlertTriangle : Info
        return (
          <div key={log.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-[3px] py-3">
            <span className="flex min-w-0 items-center gap-2">
              <Icon size={16} className="flex-none text-mut" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {log.severity !== 'info' && <span className="sr-only">{t(log.severity === 'critical' ? 'critical' : 'warning')}: </span>}
                {KNOWN_ACTIONS.includes(log.action) ? t(`actions.${log.action}`) : log.action}
              </span>
            </span>
            <time dateTime={log.createdAt} className="text-[14px] tabular-nums text-mut">
              {format.dateTime(new Date(log.createdAt), { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })}
            </time>
            {(user || command || raw) && (
              <span className="col-span-2 pl-6 text-side text-mut [overflow-wrap:anywhere]">
                {user && <span>{t('by', { user })} </span>}
                {command && <span className="font-mono text-code">{command}</span>}
                {raw}
              </span>
            )}
          </div>
        )
      })}
    </RowList>
  )
}
