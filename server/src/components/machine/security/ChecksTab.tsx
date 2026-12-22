'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { AlertTriangle, Check, Clock, HelpCircle, MinusCircle, XCircle, type LucideIcon } from 'lucide-react'
import Disclosure from '@/components/ui/Disclosure'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'
import type { SecurityCheck, SecurityCheckId, SecurityCheckStatus } from '@/lib/security-checks'
import { cn } from '@/lib/utils'
import { checkReasonKey } from './check-reason'
import CheckDetails from './CheckDetails'
import type { SecurityEventRow } from './event-text'
import PortsRow from './PortsRow'
import type { TabId } from './tab-state'
import type { SecuritySummary } from './types'
import { useLoad } from '@/hooks/useLoad'

const STATES: Record<SecurityCheckStatus, { icon: LucideIcon; tone: string }> = {
  ok: { icon: Check, tone: 'text-ok' },
  unavailable: { icon: MinusCircle, tone: 'text-mut' },
  error: { icon: XCircle, tone: 'text-crit' },
  stale: { icon: Clock, tone: 'text-warn' },
  unknown: { icon: HelpCircle, tone: 'text-mut' },
}

const EVENT_TYPES: Partial<Record<SecurityCheckId, string[]>> = {
  integrity: ['integrity'],
  config: ['drift'],
  logins: ['failed_auth', 'root_login', 'admin_login'],
}

type Props = {
  machineId: string
  version: number
  summary: SecuritySummary | null
  failed: boolean
  onRetry(): void
  isWindows: boolean
  onOpenTab(tab: TabId): void
}

type Found = { text: string; tab: TabId; critical: boolean }

export default function ChecksTab({ machineId, version, summary, failed, onRetry, isWindows, onOpenTab }: Props) {
  const t = useTranslations('machineSecurity.checks')
  const tShared = useTranslations('machineSecurity')
  const tChecks = useTranslations('securityChecks')
  const format = useFormatter()
  const [open, setOpen] = useState<SecurityCheckId[]>([])
  const events = useLoad<{ events: SecurityEventRow[]; nextCursor: string | null }>(
    `/api/vms/${machineId}/security/events?status=open,ack&severity=medium,high,critical&limit=100`,
    version,
  )

  if (!summary) {
    if (failed) return <ErrorState text={tShared('loadFailed')} onRetry={onRetry} />
    return (
      <div className="grid gap-2 py-3">
        <Skeleton className="w-3/4" />
        <Skeleton className="w-1/2" />
        <span role="status" className="sr-only">{tShared('loading')}</span>
      </div>
    )
  }

  const found = (check: SecurityCheck): Found | null => {
    if (check.id === 'vulnerabilities') {
      const { critical, total } = summary.vulnerabilities
      if (total === 0) return null
      return critical > 0
        ? { text: t('foundCritical', { count: critical }), tab: 'luecken', critical: true }
        : { text: t('foundVulnerabilities', { count: total }), tab: 'luecken', critical: false }
    }
    if (check.id === 'packages') {
      const count = summary.lastScan?.securityUpdates ?? 0
      return count > 0 ? { text: t('foundSecurityUpdates', { count }), tab: 'pakete', critical: false } : null
    }
    const types = EVENT_TYPES[check.id] ?? []
    const count = events.data?.events.filter((event) => types.includes(event.type)).length ?? 0
    if (count === 0) return null
    const text = events.data?.nextCursor ? t('foundAtLeast', { count }) : t('foundEvents', { count })
    return { text, tab: 'ereignisse', critical: false }
  }

  return (
    <div className="min-w-0">
      <RowList>
        {summary.checks.map((check) => {
          const finding = found(check)
          const working = check.status === 'ok'
          const state = STATES[check.status]
          const Icon = working && finding ? AlertTriangle : state.icon
          const tone = working && finding ? (finding.critical ? 'text-crit' : 'text-warn') : state.tone
          const reasonKey = checkReasonKey(check, isWindows)
          const reason = reasonKey ? tChecks(reasonKey) : check.detail
          return (
            <Disclosure
              key={check.id}
              head={
                <>
                  <Icon size={16} className={cn('flex-none', tone)} aria-hidden />
                  <b className="min-w-0 font-medium">{tChecks(`names.${check.id}`)}</b>
                </>
              }
              aside={
                <span className="text-mut">
                  {check.at ? format.relativeTime(new Date(check.at), new Date()) : t('noTime')}
                </span>
              }
              below={
                <span className="block text-side text-mut [overflow-wrap:anywhere]">
                  <span className={working ? undefined : state.tone}>{tChecks(`status.${check.status}`)}</span>
                  {finding && <span className={finding.critical ? 'text-crit' : 'text-warn'}>. {finding.text}</span>}
                  {reason && <span>. {reason}</span>}
                </span>
              }
              open={open.includes(check.id)}
              onToggle={() =>
                setOpen((ids) => (ids.includes(check.id) ? ids.filter((id) => id !== check.id) : [...ids, check.id]))
              }
            >
              {check.status === 'unknown' && check.id !== 'vulnerabilities' && <p>{tChecks('updateAgent')}</p>}
              <CheckDetails id={check.id} isWindows={isWindows} lastScan={summary.lastScan} />
              {finding && (
                <TextButton onClick={() => onOpenTab(finding.tab)}>{t(`show.${finding.tab}`)}</TextButton>
              )}
            </Disclosure>
          )
        })}
      </RowList>
      {events.failed && <ErrorState text={t('findingsFailed')} onRetry={events.retry} />}
      <div className="border-t border-edge">
        <PortsRow machineId={machineId} version={version} />
      </div>
    </div>
  )
}
