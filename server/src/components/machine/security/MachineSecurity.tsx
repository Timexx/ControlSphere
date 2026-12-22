'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { ShieldCheck, WifiOff } from 'lucide-react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Skeleton from '@/components/ui/Skeleton'
import Tabs from '@/components/ui/Tabs'
import type { SecurityCheck } from '@/lib/security-checks'
import type { MachineVulnerabilities } from '@/types/overview'
import ChecksTab from './ChecksTab'
import EventsTab from './EventsTab'
import HistoryTab from './HistoryTab'
import PackagesTab from './PackagesTab'
import { defaultTab, tabFromHash, type TabId } from './tab-state'
import type { SecuritySummary } from './types'
import type { UpdateTarget } from '../useMachineCommands'
import { useLoad } from '@/hooks/useLoad'
import { useScan } from './useScan'
import VulnerabilitiesTab from './VulnerabilitiesTab'

export type MachineSecurityProps = {
  machineId: string
  hostname: string
  online: boolean
  canWrite: boolean
  isWindows: boolean
  restartPending: boolean
  onInstall(target: UpdateTarget): void
  /** A command is running, no other can be started */
  busy: boolean
  onRestart(): void
  updating: boolean
}

/** Bursts of live events lead to one reload. */
const REFRESH_DELAY_MS = 2000
/** The server caches some numbers for 15 s. */
const CACHE_DELAY_MS = 16_000

const REFRESH_TYPES = new Set([
  'scan_completed', 'vulnerabilities_updated', 'security_event', 'security_events_resolved', 'audit_log',
])

export default function MachineSecurity(props: MachineSecurityProps) {
  return <SecurityCard key={props.machineId} {...props} />
}

function useRefreshVersion(machineId: string) {
  const [version, setVersion] = useState(0)
  const soon = useRef<ReturnType<typeof setTimeout>>()
  const later = useRef<ReturnType<typeof setTimeout>>()
  const refresh = useCallback(() => setVersion((n) => n + 1), [])

  useEffect(() => () => {
    clearTimeout(soon.current)
    clearTimeout(later.current)
  }, [])

  useRealtimeMessages((message) => {
    if (message.machineId !== machineId || !REFRESH_TYPES.has(message.type)) return
    if (!soon.current) {
      soon.current = setTimeout(() => {
        soon.current = undefined
        refresh()
      }, REFRESH_DELAY_MS)
    }
    if (message.type === 'scan_completed' || message.type === 'vulnerabilities_updated') {
      clearTimeout(later.current)
      later.current = setTimeout(refresh, CACHE_DELAY_MS)
    }
  }, refresh)

  return { version, refresh }
}

function SecurityCard({
  machineId, hostname, online, canWrite, isWindows, restartPending, onInstall, busy, onRestart, updating,
}: MachineSecurityProps) {
  const t = useTranslations('machineSecurity')
  const format = useFormatter()
  const { version, refresh } = useRefreshVersion(machineId)
  const scan = useScan(machineId, online)
  const summary = useLoad<SecuritySummary>(`/api/vms/${machineId}/security/summary`, version)
  const vulnerabilities = useLoad<MachineVulnerabilities>(`/api/machines/${machineId}/vulnerabilities`, version)

  const [tab, setTab] = useState<TabId | null>(null)
  // Tabs stay mounted once opened, so that filters and open rows survive
  const [visited, setVisited] = useState<TabId[]>([])
  const anchor = useRef<HTMLDivElement>(null)
  const scrollWanted = useRef(false)
  const [, setTick] = useState(0)

  const show = useCallback((id: TabId) => {
    setTab(id)
    setVisited((seen) => (seen.includes(id) ? seen : [...seen, id]))
  }, [])

  const select = useCallback((id: TabId) => {
    show(id)
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`)
  }, [show])

  useEffect(() => {
    const fromHash = () => {
      const id = tabFromHash(window.location.hash)
      if (!id) return
      scrollWanted.current = true
      show(id)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [show])

  const summaryReady = summary.data !== null || summary.failed
  const vulnerabilitiesReady = vulnerabilities.data !== null || vulnerabilities.failed

  // Chosen once: the tab must not jump when the last finding is closed
  useEffect(() => {
    if (tab || !summaryReady || !vulnerabilitiesReady || tabFromHash(window.location.hash)) return
    show(defaultTab((vulnerabilities.data?.sources.length ?? 0) > 0, summary.data?.openEvents ?? 0))
  }, [tab, summaryReady, vulnerabilitiesReady, vulnerabilities.data, summary.data, show])

  useEffect(() => {
    if (!scrollWanted.current || !summaryReady || !tab) return
    scrollWanted.current = false
    anchor.current?.scrollIntoView({ block: 'start' })
  }, [tab, summaryReady])

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30_000)
    return () => clearInterval(timer)
  }, [])

  const data = summary.data
  const lastCheck = data?.lastScan?.createdAt ?? null
  const checks: SecurityCheck[] | null = data?.checks ?? null
  const phase = scan.progress ? t(`scan.phase.${scan.progress.phase}`) : ''

  const panel = (id: TabId) => {
    if (id === 'luecken') {
      return (
        <VulnerabilitiesTab
          machineId={machineId}
          version={version}
          data={vulnerabilities.data}
          failed={vulnerabilities.failed}
          onRetry={vulnerabilities.retry}
          summary={data}
          isWindows={isWindows}
          online={online}
          canWrite={canWrite}
          restartPending={restartPending || vulnerabilities.data?.restartPending === true}
          updating={updating}
          onInstall={onInstall}
          busy={busy}
          onRestart={onRestart}
        />
      )
    }
    if (id === 'ereignisse') {
      return (
        <EventsTab
          machineId={machineId}
          hostname={hostname}
          version={version}
          online={online}
          canWrite={canWrite}
          isWindows={isWindows}
          allChecksRun={checks?.every((check) => check.status === 'ok') ?? false}
          onChanged={refresh}
        />
      )
    }
    if (id === 'pakete') {
      return (
        <PackagesTab
          machineId={machineId}
          hostname={hostname}
          version={version}
          canInstall={canWrite && !isWindows}
          disabled={!online || busy}
          onInstall={onInstall}
        />
      )
    }
    if (id === 'pruefungen') {
      return (
        <ChecksTab
          machineId={machineId}
          version={version}
          summary={data}
          failed={summary.failed}
          onRetry={summary.retry}
          isWindows={isWindows}
          onOpenTab={select}
        />
      )
    }
    return <HistoryTab machineId={machineId} version={version} />
  }

  return (
    <div ref={anchor} className="min-w-0 scroll-mt-4">
      <Card>
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
          <h2 className="text-section text-ink">{t('title')}</h2>
          {online && canWrite && (
            <Button icon={ShieldCheck} onClick={() => void scan.start()} disabled={scan.active} className="row-span-2">
              {t('scan.start')}
            </Button>
          )}
          <p className="col-start-1 text-side text-mut">
            {scan.active
              ? t('scan.running')
              : lastCheck
                ? t('lastCheck', { time: format.relativeTime(new Date(lastCheck), new Date()) })
                : data ? t('neverChecked') : summary.failed ? t('lastCheckUnknown') : ''}
          </p>
        </div>

        {scan.progress && (
          <div className="mb-2 flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <div
              role="progressbar"
              aria-label={t('scan.running')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(scan.progress.progress)}
              className="h-[5px] min-w-[120px] flex-1 overflow-hidden rounded-[3px] bg-up2"
            >
              <div
                className="h-full bg-ink transition-[width] duration-200 ease-linear motion-reduce:transition-none"
                style={{ width: `${Math.max(2, scan.progress.progress)}%` }}
              />
            </div>
            {/* Only the phase is announced, not every second of the countdown */}
            <p className="text-side tabular-nums text-mut">
              <span role="status">{phase}</span>
              {scan.eta !== null && scan.eta > 0 && <span>, {t('scan.eta', { seconds: scan.eta })}</span>}
            </p>
          </div>
        )}

        {!online && (
          <p className="mb-2 flex items-start gap-2 text-side text-mut">
            <WifiOff size={16} className="mt-0.5 flex-none" aria-hidden />
            {t('offline')}
          </p>
        )}

        <Tabs<TabId>
          label={t('title')}
          value={tab ?? 'pruefungen'}
          onChange={select}
          tabs={[
            {
              id: 'luecken',
              label: t('tabs.vulnerabilities'),
              count: data?.vulnerabilities.critical,
              countLabel: t('tabs.critical'),
              tone: 'crit',
            },
            { id: 'ereignisse', label: t('tabs.events'), count: data?.openEvents, countLabel: t('tabs.open'), tone: 'warn' },
            { id: 'pakete', label: t('tabs.packages') },
            { id: 'pruefungen', label: t('tabs.checks') },
            { id: 'verlauf', label: t('tabs.history') },
          ]}
        >
          {!tab && <Skeleton className="w-1/2" />}
          {visited.map((id) => (
            <div key={id} hidden={id !== tab}>
              {panel(id)}
            </div>
          ))}
        </Tabs>
      </Card>
    </div>
  )
}
