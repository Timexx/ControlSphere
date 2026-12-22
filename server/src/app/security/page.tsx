'use client'

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useTranslations, useLocale } from 'next-intl'
import { Shield, ShieldAlert, ShieldCheck, ShieldHalf, Server, Clock, Info } from 'lucide-react'
import { type Locale } from 'date-fns'
import { de, enUS } from 'date-fns/locale'
import AppShell from '@/components/AppShell'
import StatusBadge from '@/components/StatusBadge'
import AddAgentModal from '@/components/AddAgentModal'
import { countFailedChecks } from '@/components/SecurityChecks'
import { getVulnerabilityLink, SeverityPill } from '@/components/VulnerablePackages'
import type { SecurityCheck, SecurityStatus } from '@/lib/security-checks'
import { formatDistanceToNow } from 'date-fns'

type OverviewItem = {
  machineId: string
  hostname: string
  agentStatus: string
  securityStatus: SecurityStatus
  openEvents: number
  highestSeverity: string
  lastScanAt: string | null
  summary: any
  securityUpdates?: number
  vulnerabilities: { critical: number; high: number; medium: number; low: number; unknown: number; total: number; unfixed: number }
  checks: SecurityCheck[]
}

type CveState = {
  status: 'syncing' | 'error' | 'idle'
  progress: { done: number; total: number } | null
  lastSync: string | null
  error: string | null
  totalCves: number | null
}

type CveItem = {
  id: string
  severity: string
  score: number | null
  publishedAt: string | null
  description: string | null
  machines: number
  fixable: boolean
}

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'] as const
const SYNC_POLL_MS = 3000
const CVE_STATE_POLL_MS = 60000

export default function SecurityOverviewPage() {
  const t = useTranslations('security')
  const locale = useLocale()
  const dateLocale = locale === 'de' ? de : enUS
  const [items, setItems] = useState<OverviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)
  const [cveState, setCveState] = useState<CveState>({ status: 'idle', progress: null, lastSync: null, error: null, totalCves: null })
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [cveDialogOpen, setCveDialogOpen] = useState(false)
  const [cveInfoDialogOpen, setCveInfoDialogOpen] = useState(false)
  const [cveList, setCveList] = useState<CveItem[]>([])
  const [cveListLoading, setCveListLoading] = useState(false)
  const [cveSearch, setCveSearch] = useState('')
  const [cveSeverityFilter, setCveSeverityFilter] = useState<'all' | (typeof SEVERITIES)[number]>('all')
  const [cveNextCursor, setCveNextCursor] = useState<string | null>(null)
  const [cveLoadingMore, setCveLoadingMore] = useState(false)
  // Bumped on every filter change; responses of older requests are discarded
  const cveRequestRef = useRef(0)
  const overviewBusyRef = useRef(false)
  const wasSyncingRef = useRef(false)

  const loadData = async () => {
    if (overviewBusyRef.current) return
    overviewBusyRef.current = true
    try {
      const res = await fetch('/api/security/overview', { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setItems(data.items || [])
    } catch (error) {
      console.error('Failed to fetch security overview', error)
    } finally {
      overviewBusyRef.current = false
      setLoading(false)
    }
  }

  const applyCveState = (data: Partial<CveState>) => {
    setCveState({
      status: data.status ?? 'idle',
      progress: data.progress ?? null,
      lastSync: data.lastSync ?? null,
      error: data.error ?? null,
      totalCves: data.totalCves ?? null
    })
  }

  const loadCveState = async () => {
    try {
      const res = await fetch('/api/security/cve', { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      applyCveState(await res.json())
    } catch (error) {
      console.error('Failed to fetch the state of the CVE check', error)
    }
  }

  const triggerCveSync = async () => {
    setSyncing(true)
    setSyncMessage(null)
    try {
      const res = await fetch('/api/security/cve', { method: 'POST' })
      if (res.status === 403) {
        setSyncMessage(t('cveSync.status.forbidden'))
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      applyCveState(data.accepted ? { ...data, status: 'syncing' } : data)
      setSyncMessage(data.accepted ? t('cveSync.status.started') : t('cveSync.status.alreadyRunning'))
    } catch (error) {
      console.error('Failed to trigger CVE sync', error)
      setSyncMessage(t('cveSync.status.failed'))
    } finally {
      setSyncing(false)
    }
  }

  const fetchCvePage = async (cursor?: string) => {
    const params = new URLSearchParams()
    const term = cveSearch.trim().slice(0, 100)
    if (term) params.set('q', term)
    if (cveSeverityFilter !== 'all') params.set('severity', cveSeverityFilter)
    if (cursor) params.set('cursor', cursor)
    const res = await fetch(`/api/security/cve/list?${params}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  }

  useEffect(() => {
    if (!cveDialogOpen) return
    const request = ++cveRequestRef.current
    setCveListLoading(true)
    setCveNextCursor(null)
    const timer = setTimeout(async () => {
      try {
        const data = await fetchCvePage()
        if (request !== cveRequestRef.current) return
        setCveList(data.items || [])
        setCveNextCursor(data.nextCursor ?? null)
      } catch (error) {
        console.error('Failed to fetch CVE list', error)
        if (request !== cveRequestRef.current) return
        setCveList([])
      }
      setCveListLoading(false)
    }, 300)
    return () => {
      clearTimeout(timer)
      cveRequestRef.current++
    }
  }, [cveDialogOpen, cveSearch, cveSeverityFilter])

  const loadMoreCves = async () => {
    if (!cveNextCursor || cveLoadingMore) return
    const request = cveRequestRef.current
    setCveLoadingMore(true)
    try {
      const data = await fetchCvePage(cveNextCursor)
      if (request !== cveRequestRef.current) return
      setCveList((prev) => [...prev, ...(data.items || [])])
      setCveNextCursor(data.nextCursor ?? null)
    } catch (error) {
      console.error('Failed to fetch more CVEs', error)
    } finally {
      setCveLoadingMore(false)
    }
  }

  useEffect(() => {
    // Load both in parallel on mount
    Promise.all([loadData(), loadCveState()])
    
    // Only poll when tab is visible
    let interval: NodeJS.Timeout | null = null
    
    const startPolling = () => {
      interval = setInterval(loadData, 30000)
    }
    const stopPolling = () => {
      if (interval) clearInterval(interval)
    }
    
    const handleVisibility = () => {
      if (document.hidden) {
        stopPolling()
      } else {
        loadData()
        stopPolling()
        startPolling()
      }
    }
    
    startPolling()
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  // Faster while a check is running, to show its progress
  useEffect(() => {
    const interval = setInterval(
      () => { if (!document.hidden) loadCveState() },
      cveState.status === 'syncing' ? SYNC_POLL_MS : CVE_STATE_POLL_MS
    )
    return () => clearInterval(interval)
  }, [cveState.status])

  useEffect(() => {
    if (cveState.status === 'syncing') {
      wasSyncingRef.current = true
    } else if (wasSyncingRef.current) {
      wasSyncingRef.current = false
      setSyncMessage(null)
      loadData()
    }
  }, [cveState.status])

  // Green only if really everything was checked
  const allChecked = items.every((m) => countFailedChecks(m.checks) === 0)
  const stableCount = items.filter((m) => m.securityStatus === 'good').length
  const openCount = items.filter((m) => m.securityStatus === 'warn' || m.securityStatus === 'critical').length
  const uncheckedCount = items.filter((m) => m.securityStatus === 'unknown').length
  const totalCritical = items.reduce((sum, m) => sum + m.vulnerabilities.critical, 0)
  const totalHigh = items.reduce((sum, m) => sum + m.vulnerabilities.high, 0)

  return (
    <AppShell
      onAddAgent={() => setShowAddModal(true)}
    >
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-cyan-200/70 font-mono">
              {t('header.eyebrow')}
            </p>
            <h2 className="text-2xl font-semibold text-white">{t('header.title')}</h2>
            <p className="text-sm text-slate-300">
              {t('header.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge
              icon={<Server className="h-4 w-4" />}
              label={t('badges.systems', { count: items.length })}
              tone="info"
            />
            <StatusBadge
              icon={<ShieldCheck className="h-4 w-4" />}
              label={t('badges.stable', { count: stableCount })}
              tone={allChecked ? 'good' : 'info'}
            />
            <StatusBadge
              icon={<ShieldAlert className="h-4 w-4" />}
              label={t('badges.open', { count: openCount })}
              tone="warn"
            />
            {uncheckedCount > 0 && (
              <StatusBadge
                icon={<Shield className="h-4 w-4" />}
                label={t('badges.unchecked', { count: uncheckedCount })}
                tone="info"
              />
            )}
            {totalCritical > 0 && (
              <StatusBadge
                icon={<ShieldAlert className="h-4 w-4" />}
                label={`${totalCritical} ${t('severity.critical')}`}
                tone="critical"
              />
            )}
            {totalHigh > 0 && (
              <StatusBadge
                icon={<ShieldAlert className="h-4 w-4" />}
                label={`${totalHigh} ${t('severity.high')}`}
                tone="warn"
              />
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1118]/70 shadow-[0_0_30px_rgba(0,243,255,0.06)] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/50">
            <div className="space-y-1">
              <div className="text-[11px] uppercase tracking-[0.22em] text-slate-400 font-mono">
                {t('cveSync.eyebrow')}
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-white font-semibold text-lg">{t('cveSync.title')}</h3>
                <button
                  onClick={() => setCveInfoDialogOpen(true)}
                  className="h-7 w-7 rounded-lg border border-slate-700 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/50 hover:bg-cyan-500/5 transition-all flex items-center justify-center"
                  title={t('cveSync.infoButton')}
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={triggerCveSync}
                disabled={syncing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 h-9 rounded-lg border border-cyan-500/50 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 transition-colors disabled:opacity-60 text-sm font-medium"
              >
                <ShieldAlert className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? t('cveSync.buttonLoading') : t('cveSync.button')}</span>
              </button>
              <button
                onClick={() => { setCveList([]); setCveListLoading(true); setCveDialogOpen(true) }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 h-9 rounded-lg border border-slate-700 bg-[#0d141d] text-slate-200 hover:border-cyan-500/60 hover:bg-slate-800/50 transition-colors text-sm font-medium"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>{t('cveSync.viewMirror')}</span>
              </button>
            </div>
          </div>
          
          {/* Content */}
          <div className="px-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column - Description & Info */}
              <div className="space-y-3">
                <p className="text-sm text-slate-300 leading-relaxed">
                  {t('cveSync.subtitle')}
                </p>
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-400 flex items-start gap-2">
                    <span className="text-cyan-400 mt-0.5">•</span>
                    <span>{t('cveSync.automatic')}</span>
                  </p>
                  <p className="text-xs text-slate-400 flex items-start gap-2">
                    <span className="text-cyan-400 mt-0.5">•</span>
                    <span>{t('cveSync.manual')}</span>
                  </p>
                  <p className="text-xs text-amber-400/80 flex items-start gap-2">
                    <span className="text-amber-400 mt-0.5">⚠</span>
                    <span>{t('cveSync.beta')}</span>
                  </p>
                </div>
              </div>

              {/* Right Column - Status & Coverage */}
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('cveSync.lastSync')}</span>
                    <span className="text-xs text-slate-300">
                      {cveState.lastSync ? formatDistanceToNow(new Date(cveState.lastSync), { addSuffix: true, locale: dateLocale }) : t('cveSync.stateUnknown')}
                    </span>
                  </div>
                  {cveState.status === 'syncing' && (
                    <div className="text-xs text-slate-300">
                      {cveState.progress
                        ? t('cveSync.progress', { done: cveState.progress.done, total: cveState.progress.total })
                        : t('cveSync.running')}
                    </div>
                  )}
                  {cveState.error && (
                    <div className="text-xs text-rose-300 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400"></span>
                      {cveState.error}
                    </div>
                  )}
                  {syncMessage && (
                    <div className="text-xs text-cyan-300 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                      {syncMessage}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-800 bg-slate-900/40">
                    <span className="text-slate-400">CVEs:</span>
                    <span className="text-cyan-300 font-semibold">{cveState.totalCves ?? '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-slate-400 text-sm">{t('states.loading')}</div>
        ) : items.length === 0 ? (
          <div className="text-slate-400 text-sm">{t('states.empty')}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {items.map((item) => (
              <SecurityCard key={item.machineId} item={item} t={t} dateLocale={dateLocale} />
            ))}
          </div>
        )}
      </div>

      {showAddModal && (
        <AddAgentModal onClose={() => setShowAddModal(false)} />
      )}

      {cveInfoDialogOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0A0F16] border border-slate-700 rounded-xl max-w-2xl w-full max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <div className="flex items-center gap-2 text-cyan-200">
                <Info className="h-5 w-5" />
                <div>
                  <h2 className="text-lg font-semibold">{t('cveInfoDialog.title')}</h2>
                  <p className="text-xs text-slate-400">{t('cveInfoDialog.subtitle')}</p>
                </div>
              </div>
              <button
                onClick={() => setCveInfoDialogOpen(false)}
                className="h-8 w-8 rounded-lg border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="p-6 overflow-auto max-h-[calc(80vh-4rem)] space-y-4">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-cyan-200 mb-2">{t('cveInfoDialog.source.title')}</h3>
                  <p className="text-sm text-slate-300">{t('cveInfoDialog.source.description')}</p>
                </div>
                
                <div className="rounded-lg border border-slate-800 bg-[#0C121A]/70 p-4 space-y-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('cveInfoDialog.source.api.label')}</p>
                    <a
                      href="https://api.osv.dev"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-cyan-300 hover:text-cyan-100 font-mono break-all"
                    >
                      https://api.osv.dev
                    </a>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-cyan-200 mb-2">{t('cveInfoDialog.ecosystems.title')}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {['Debian', 'Ubuntu', 'Alpine', 'Rocky Linux', 'AlmaLinux'].map((eco) => (
                      <span key={eco} className="px-2 py-1 rounded-md border border-slate-700 bg-slate-800/60 text-xs text-slate-300">
                        {eco}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 mt-2">{t('cveInfoDialog.ecosystems.windows')}</p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-cyan-200 mb-2">{t('cveInfoDialog.updateCycle.title')}</h3>
                  <p className="text-sm text-slate-300">{t('cveInfoDialog.updateCycle.description')}</p>
                </div>

                <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                  <p className="text-xs text-cyan-200">
                    <strong>{t('cveInfoDialog.note.title')}</strong> {t('cveInfoDialog.note.description')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {cveDialogOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0A0F16] border border-slate-700 rounded-xl max-w-5xl w-full max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <div className="flex items-center gap-2 text-cyan-200">
                <ShieldAlert className="h-5 w-5" />
                <div>
                  <h2 className="text-lg font-semibold">{t('cveDialog.title')}</h2>
                  <p className="text-xs text-slate-400">{t('cveDialog.subtitle')}</p>
                </div>
              </div>
              <button
                onClick={() => setCveDialogOpen(false)}
                className="h-8 w-8 rounded-lg border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="p-4 overflow-auto max-h-[calc(80vh-4rem)]">
              <div className="space-y-3">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-2 w-full md:w-auto">
                    <input
                      value={cveSearch}
                      onChange={(e) => setCveSearch(e.target.value)}
                      placeholder={t('cveDialog.searchPlaceholder')}
                      className="w-full md:w-72 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">{t('cveDialog.filterSeverity')}</label>
                    <select
                      value={cveSeverityFilter}
                      onChange={(e) => setCveSeverityFilter(e.target.value as typeof cveSeverityFilter)}
                      className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value="all">{t('cveDialog.filterAll')}</option>
                      {SEVERITIES.map((level) => (
                        <option key={level} value={level}>{t(`severity.${level}`)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {cveListLoading && cveList.length === 0 ? (
                  <div className="text-sm text-slate-300">{t('cveDialog.loading')}</div>
                ) : cveList.length === 0 ? (
                  <div className="text-sm text-slate-400">
                    {cveSearch.trim() || cveSeverityFilter !== 'all' ? t('cveDialog.noResults') : t('cveDialog.empty')}
                  </div>
                ) : (
                  cveList.map((item) => (
                  <div key={item.id} className="rounded-lg border border-slate-800 bg-[#0C121A]/70 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <a
                        href={getVulnerabilityLink(item.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-cyan-200 hover:text-cyan-50"
                      >
                        {item.id}
                      </a>
                      <SeverityPill severity={item.severity} />
                    </div>
                    <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 mt-1">
                      {item.score != null && (
                        <span className="px-2 py-0.5 rounded border border-slate-700 text-[11px] text-slate-100">
                          CVSS {Number(item.score).toFixed(1)}
                        </span>
                      )}
                      {item.publishedAt && (
                        <span className="text-slate-400">
                          {new Date(item.publishedAt).toLocaleString()}
                        </span>
                      )}
                      <span className="ml-auto text-slate-400">
                        {t('cveDialog.machines')} <span className="text-slate-200">{item.machines}</span>
                      </span>
                      <span className="text-slate-400">
                        {t('cveDialog.fixable')} <span className={item.fixable ? 'text-emerald-300' : 'text-slate-200'}>{item.fixable ? t('cveDialog.yes') : t('cveDialog.no')}</span>
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    )}
                  </div>
                  ))
                )}
                {cveNextCursor && (
                  <button
                    onClick={loadMoreCves}
                    disabled={cveLoadingMore}
                    className="w-full rounded-lg border border-slate-700 bg-[#0d141d] px-4 py-2 text-sm font-medium text-slate-200 hover:border-cyan-500/60 hover:bg-slate-800/50 transition-colors disabled:opacity-60"
                  >
                    {t('cveDialog.loadMore')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

function SecurityCard({ item, t, dateLocale }: { item: OverviewItem; t: ReturnType<typeof useTranslations>; dateLocale: Locale }) {
  const tDetail = useTranslations('securityDetail')
  const tChecks = useTranslations('securityChecks')
  const StatusIcon = { good: ShieldCheck, warn: ShieldHalf, critical: ShieldAlert, unknown: Shield }[item.securityStatus]
  const failedCount = countFailedChecks(item.checks)
  const failedNames = item.checks
    .filter((check) => check.status !== 'ok')
    .map((check) => tChecks(`names.${check.id}`))
    .join(', ')
  
  // Force re-render every 10 seconds to update relative timestamps
  const [, setTick] = useState(0)
  useEffect(() => {
    const interval = setInterval(() => setTick(prev => prev + 1), 10000)
    return () => clearInterval(interval)
  }, [])

  const formattedDistance = useMemo(() => {
    if (!item.lastScanAt) return null
    return formatDistanceToNow(new Date(item.lastScanAt), { locale: dateLocale })
  }, [item.lastScanAt, dateLocale])

  return (
    <Link
      href={`/security/${item.machineId}`}
      className={`block rounded-xl border border-slate-800 bg-[#0B1118]/70 hover:border-cyan-500/50 transition-all shadow-[0_0_35px_rgba(0,243,255,0.05)] p-4 space-y-4 ${
        item.securityUpdates && item.securityUpdates > 0 ? 'border-rose-500/70 ring-1 ring-rose-500/30' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 font-mono">
            {item.machineId.slice(0, 8)}
          </p>
          <h3 className="text-lg font-semibold text-white">{item.hostname}</h3>
        </div>
        <div className="flex items-center gap-2">
          {item.securityUpdates && item.securityUpdates > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-rose-500/60 bg-rose-500/10 text-rose-100 text-[11px] font-semibold uppercase tracking-[0.14em]">
              <ShieldAlert className="h-3.5 w-3.5" />
              {tDetail('packageStatus.securityUpdate')}
            </span>
          )}
          <div className="h-11 w-11 rounded-lg border border-slate-700 bg-slate-900/60 flex items-center justify-center">
            <StatusIcon className="h-5 w-5 text-cyan-300" />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <span
          className={`px-2.5 py-1 rounded-full border text-xs uppercase tracking-[0.16em] ${
            item.securityStatus === 'good'
              ? 'border-emerald-500/50 text-emerald-200 bg-emerald-500/10'
              : item.securityStatus === 'warn'
                ? 'border-amber-400/50 text-amber-200 bg-amber-500/10'
                : item.securityStatus === 'critical'
                  ? 'border-rose-500/50 text-rose-200 bg-rose-500/10'
                  : 'border-slate-600 text-slate-300 bg-slate-800/60'
          }`}
        >
          {t(`cards.status.${item.securityStatus}`)}
        </span>
        <span className="text-slate-400">
          {t('cards.agent')} <span className="text-slate-200">{item.agentStatus}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Clock className="h-4 w-4 text-cyan-300" />
        {formattedDistance ? (
          <span>{t('cards.lastScan', { distance: formattedDistance })}</span>
        ) : (
          <span>{t('cards.noScan')}</span>
        )}
      </div>
      {failedCount > 0 && (
        <div className="text-xs text-slate-400">
          <span title={failedNames}>{tChecks('inactive', { count: failedCount })}</span>
          <span className="sr-only">: {failedNames}</span>
        </div>
      )}
      {/* Vulnerability Severity Badges */}
      {item.vulnerabilities.total > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {item.vulnerabilities.critical > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-rose-500 bg-rose-500/20 text-rose-200 text-[11px] font-semibold">
              <ShieldAlert className="h-3 w-3" />
              {item.vulnerabilities.critical} {t('severity.critical')}
            </span>
          )}
          {item.vulnerabilities.high > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-orange-500 bg-orange-500/20 text-orange-200 text-[11px] font-semibold">
              <ShieldAlert className="h-3 w-3" />
              {item.vulnerabilities.high} {t('severity.high')}
            </span>
          )}
          {item.vulnerabilities.medium > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-500 bg-amber-500/20 text-amber-200 text-[11px] font-semibold">
              {item.vulnerabilities.medium} {t('severity.medium')}
            </span>
          )}
          {item.vulnerabilities.low > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-600 bg-slate-700/30 text-slate-300 text-[11px] font-semibold">
              {item.vulnerabilities.low} {t('severity.low')}
            </span>
          )}
          {item.vulnerabilities.unknown > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-600 bg-slate-700/30 text-slate-300 text-[11px] font-semibold">
              {item.vulnerabilities.unknown} {t('severity.unknown')}
            </span>
          )}
        </div>
      )}
    </Link>
  )
}
