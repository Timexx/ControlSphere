'use client'

import { useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Download, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import Button from '@/components/ui/Button'
import Disclosure from '@/components/ui/Disclosure'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Segmented from '@/components/ui/Segmented'
import SeverityBar from '@/components/ui/SeverityBar'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'
import type { MachineVulnerabilities, SourceVulnerabilities } from '@/types/overview'
import { checkReasonKey } from './check-reason'
import { useSourceName } from './source-name'
import { defaultVulnFilter, type VulnFilter } from './tab-state'
import type { SecuritySummary } from './types'
import type { UpdateTarget } from '../useMachineCommands'
import VulnerabilityList from './VulnerabilityList'

const SEVERITY_QUERY: Record<VulnFilter, string | null> = { critical: 'critical', high: 'critical,high', all: null }

function shownCounts(source: SourceVulnerabilities, filter: VulnFilter) {
  return {
    critical: source.critical,
    high: filter === 'critical' ? 0 : source.high,
    rest: filter === 'all' ? source.total - source.critical - source.high : 0,
  }
}

type Props = {
  machineId: string
  version: number
  data: MachineVulnerabilities | null
  failed: boolean
  onRetry(): void
  summary: SecuritySummary | null
  isWindows: boolean
  online: boolean
  canWrite: boolean
  restartPending: boolean
  updating: boolean
  onInstall(target: UpdateTarget): void
  busy: boolean
  onRestart(): void
}

export default function VulnerabilitiesTab({
  machineId, version, data, failed, onRetry, summary, isWindows, online, canWrite, restartPending, updating,
  onInstall, busy, onRestart,
}: Props) {
  const t = useTranslations('machineSecurity.vulnerabilities')
  const sourceName = useSourceName()
  const tShared = useTranslations('machineSecurity')
  const tChecks = useTranslations('securityChecks')
  const format = useFormatter()
  const [filter, setFilter] = useState<VulnFilter | null>(null)
  const [open, setOpen] = useState<string[]>([])
  const [unfixedOpen, setUnfixedOpen] = useState(false)
  const [allUnfixed, setAllUnfixed] = useState(false)

  useEffect(() => {
    if (data?.sources.length) setFilter((chosen) => chosen ?? defaultVulnFilter(data.sources))
  }, [data])

  if (!data) {
    if (failed) return <ErrorState text={tShared('loadFailed')} onRetry={onRetry} />
    return (
      <div className="grid gap-2 py-3">
        <Skeleton className="w-3/4" />
        <Skeleton className="w-1/2" />
        <span role="status" className="sr-only">{tShared('loading')}</span>
      </div>
    )
  }

  const active = filter ?? defaultVulnFilter(data.sources)
  const rows = data.sources
    .map((source) => ({ source, counts: shownCounts(source, active) }))
    .filter(({ counts }) => counts.critical + counts.high + counts.rest > 0)
  const max = Math.max(1, ...rows.map(({ counts }) => counts.critical + counts.high + counts.rest))

  const total = summary?.vulnerabilities
  const label = (value: VulnFilter, count: number | undefined) =>
    count === undefined ? t(`filter.${value}`) : `${t(`filter.${value}`)} ${format.number(count)}`
  const scan = summary?.lastScan
  // Security updates close the vulnerabilities; without any the fix is in the other updates
  const target = scan && scan.securityUpdates === 0 ? 'all' : 'security'
  const updates = scan ? scan.securityUpdates || scan.updates : 0
  const check = summary?.checks.find((entry) => entry.id === 'vulnerabilities')
  const reasonKey = check ? checkReasonKey(check, isWindows) : null
  const installable = data.sources.length > 0 && (updating || updates > 0)
  const toggle = (name: string) =>
    setOpen((names) => (names.includes(name) ? names.filter((n) => n !== name) : [...names, name]))

  return (
    <div className="min-w-0">
      {data.sources.length > 0 ? (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
            <p className="min-w-0 flex-[1_1_220px]">
              {updating ? t('installing')
                : updates > 0 || !scan ? t('closedByUpdates')
                : restartPending ? t('closedByRestart')
                : t('waitingForSource')}
            </p>
            <Segmented<VulnFilter>
              label={t('filter.label')}
              value={active}
              onChange={setFilter}
              options={[
                { value: 'critical', label: label('critical', total?.critical) },
                { value: 'high', label: label('high', total && total.critical + total.high) },
                { value: 'all', label: label('all', total?.total) },
              ]}
            />
          </div>
          {check && check.status !== 'ok' && (
            <p className="mb-2 text-side text-warn">
              {tChecks(`names.${check.id}`)}: {reasonKey ? tChecks(reasonKey) : tChecks(`status.${check.status}`)}
            </p>
          )}
          {rows.length === 0 ? (
            <p className="py-2.5 text-mut">{t('noneWithSeverity')}</p>
          ) : (
            <RowList>
              {rows.map(({ source, counts }) => (
                <Disclosure
                  key={source.name}
                  head={<b className="min-w-0 font-medium [overflow-wrap:anywhere]">{sourceName(source.name)}</b>}
                  aside={
                    <span className="flex flex-wrap justify-end gap-x-2">
                      {counts.critical > 0 && <span className="text-crit">{t('count.critical', { count: counts.critical })}</span>}
                      {counts.high > 0 && <span className="text-warn">{t('count.high', { count: counts.high })}</span>}
                      {counts.rest > 0 && <span className="text-mut">{t('count.other', { count: counts.rest })}</span>}
                    </span>
                  }
                  below={
                    <span className="grid gap-1.5">
                      <span className="font-mono text-code text-mut [overflow-wrap:anywhere]">
                        {source.version} → {source.fixedVersion}
                      </span>
                      <SeverityBar {...counts} max={max} />
                    </span>
                  }
                  open={open.includes(source.name)}
                  onToggle={() => toggle(source.name)}
                >
                  <p className="text-side text-mut [overflow-wrap:anywhere]">
                    {t('packages', { names: source.packages.join(', ') })}
                  </p>
                  <VulnerabilityList
                    machineId={machineId}
                    source={source.name}
                    severity={SEVERITY_QUERY[active]}
                    version={version}
                  />
                </Disclosure>
              ))}
            </RowList>
          )}
        </>
      ) : check?.status === 'ok' ? (
        <EmptyState
          icon={ShieldCheck}
          title={t('none')}
          // A kernel that is not covered must not pass as checked
          text={reasonKey ? tChecks(reasonKey) : data.unfixed.total > 0 ? t('noneUnfixed') : undefined}
        />
      ) : (
        // Without a working check an empty list says nothing
        <EmptyState
          icon={ShieldAlert}
          title={t('notChecked')}
          text={reasonKey ? tChecks(reasonKey) : check ? tChecks(`status.${check.status}`) : undefined}
        />
      )}

      {canWrite && (installable || restartPending) && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {installable && (
            <Button icon={Download} onClick={() => onInstall(target)} disabled={!online || busy}>
              {updating ? t('installRunning') : t('install', { count: updates })}
            </Button>
          )}
          {restartPending && !updating && (
            <Button icon={RefreshCw} onClick={onRestart} disabled={!online || busy}>{t('restart')}</Button>
          )}
        </div>
      )}
      {restartPending && <p className="mt-2 text-side text-mut">{t('kernelNeedsRestart')}</p>}

      {data.unfixed.total > 0 && (
        <div className="mt-4 border-t border-edge">
          <Disclosure
            head={<b className="min-w-0 font-medium">{t('unfixed', { count: data.unfixed.total })}</b>}
            aside={<span className="text-mut">{t('nothingToDo')}</span>}
            open={unfixedOpen}
            onToggle={() => setUnfixedOpen((value) => !value)}
          >
            <p className="max-w-[68ch] text-mut">{t('unfixedExplanation')}</p>
            {data.unfixed.top.length > 0 && (
              <p className="max-w-[68ch] text-mut [overflow-wrap:anywhere]">
                {t('mostFrequent', {
                  list: data.unfixed.top.map((p) => `${sourceName(p.name)} (${format.number(p.count)})`).join(', '),
                })}
              </p>
            )}
            {allUnfixed ? (
              <VulnerabilityList machineId={machineId} source={null} severity={null} version={version} />
            ) : (
              <TextButton onClick={() => setAllUnfixed(true)}>{t('showAll')}</TextButton>
            )}
          </Disclosure>
        </div>
      )}
    </div>
  )
}
