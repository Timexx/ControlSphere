'use client'

import { useLocale, useTranslations } from 'next-intl'
import { formatDistanceToNow } from 'date-fns'
import { de, enUS } from 'date-fns/locale'
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, ListChecks, MinusCircle } from 'lucide-react'
import type { SecurityCheck, SecurityCheckStatus, SecurityStatus } from '@/lib/security-checks'
import { cn } from '@/lib/utils'

/** Answer of /api/vms/<id>/security/summary */
export type SecuritySummary = {
  openEvents: number
  highestSeverity: 'medium' | 'high' | 'critical' | null
  vulnerabilities: Record<'critical' | 'high' | 'medium' | 'low' | 'unknown' | 'total' | 'unfixed', number>
  checks: SecurityCheck[]
  restartPending: boolean
  securityStatus: SecurityStatus
  lastScan: { createdAt: string; updates: number; securityUpdates: number } | null
}

export function countFailedChecks(checks: SecurityCheck[]): number {
  return checks.filter((check) => check.status !== 'ok').length
}

/** Translation key (namespace securityChecks) for a reason of the CVE check. */
export function vulnerabilityReasonKey(detail: string | null, isWindows: boolean) {
  switch (detail) {
    case 'unsupported_system':
      return isWindows ? 'reason.unsupportedWindows' : 'reason.unsupportedSystem'
    case 'agent_outdated':
      return 'reason.agentOutdated'
    case 'kernel_not_covered':
      return 'reason.kernelNotCovered'
    default:
      return null
  }
}

/** Fixed texts of the agent. Anything else is an error message, shown as it is. */
const AGENT_DETAILS: Record<string, string> = {
  'baseline created': 'agent.baselineCreated',
  'no SSH server installed': 'agent.noSshServer',
  'neither journal nor log file found': 'agent.noLoginLog',
  'no supported package manager': 'agent.noPackageManager',
  'not supported on Windows': 'agent.notOnWindows',
  starting: 'agent.starting'
}

const STATUS_STYLES: Record<SecurityCheckStatus, { icon: typeof CheckCircle2; tone: string }> = {
  ok: { icon: CheckCircle2, tone: 'text-emerald-300' },
  unavailable: { icon: MinusCircle, tone: 'text-slate-400' },
  error: { icon: AlertTriangle, tone: 'text-orange-300' },
  stale: { icon: Clock, tone: 'text-amber-300' },
  unknown: { icon: HelpCircle, tone: 'text-slate-400' }
}

export default function SecurityChecks({ checks, isWindows }: { checks: SecurityCheck[]; isWindows: boolean }) {
  const t = useTranslations('securityChecks')
  const dateLocale = useLocale() === 'de' ? de : enUS

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A0F16]/80 p-4 space-y-3 shadow-[0_0_30px_rgba(0,243,255,0.06)]">
      <div className="flex items-center gap-2 text-sm text-slate-200">
        <ListChecks className="h-4 w-4" />
        <h3 className="font-semibold">{t('title')}</h3>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
        {checks.map((check) => {
          const { icon: Icon, tone } = STATUS_STYLES[check.status]
          const isVulnerabilities = check.id === 'vulnerabilities'
          const reasonKey = isVulnerabilities
            ? vulnerabilityReasonKey(check.detail, isWindows)
            : AGENT_DETAILS[check.detail ?? '']
          const detail = reasonKey ? t(reasonKey) : check.detail
          return (
            <li key={check.id} className="rounded-lg border border-slate-800 bg-[#0C121A]/70 p-3 space-y-1">
              <div className="flex items-center gap-2">
                <Icon className={cn('h-4 w-4 shrink-0', tone)} aria-hidden="true" />
                <span className="text-sm text-white">{t(`names.${check.id}`)}</span>
              </div>
              <p className={cn('text-xs', tone)}>{t(`status.${check.status}`)}</p>
              {check.at && (
                <p className="text-[11px] text-slate-500">
                  {formatDistanceToNow(new Date(check.at), { addSuffix: true, locale: dateLocale })}
                </p>
              )}
              {check.status === 'unknown' && !isVulnerabilities && (
                <p className="text-[11px] text-slate-400">{t('updateAgent')}</p>
              )}
              {detail && <p className="text-[11px] text-slate-400 break-words">{detail}</p>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
