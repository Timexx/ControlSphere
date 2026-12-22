'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import {
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  ListChecks,
  ActivitySquare,
  PackageSearch,
  TerminalSquare,
  Info,
  Download,
  ChevronDown,
  ChevronUp,
  BookOpen,
  X,
  RefreshCw,
  CheckCircle2,
  Filter
} from 'lucide-react'
import AppShell from '@/components/AppShell'
import StatusBadge from '@/components/StatusBadge'
import AddAgentModal from '@/components/AddAgentModal'
import SecurityChecks, { countFailedChecks, vulnerabilityReasonKey, type SecuritySummary } from '@/components/SecurityChecks'
import VulnerablePackages, { SeverityPill } from '@/components/VulnerablePackages'
import { formatDistanceToNow } from 'date-fns'
import { de, enUS } from 'date-fns/locale'
import type { Locale } from 'date-fns'
import { cn } from '@/lib/utils'
import { lookupPort, riskBadgeColors, type PortLookupResult } from '@/lib/well-known-ports'

type SecurityEvent = {
  id: string
  type: string
  severity: string
  message: string
  status: string
  createdAt: string
}

type EventGroup = {
  key: string
  type: string
  severity: string
  messagePrefix: string
  count: number
  latestCreatedAt: string
  latestStatus: string
}

type GroupEntry = {
  events: SecurityEvent[]
  nextCursor: string | null
  loading: boolean
}

type PackageCounts = {
  total: number
  updateAvailable: number
  securityUpdates: number
}

const PACKAGE_PAGE_SIZE = 100
const LIVE_RELOAD_INTERVAL_MS = 2000
const SCAN_TIMEOUT_MS = 30000
const SCAN_PHASES = ['starting', 'running', 'inventory', 'integrity', 'config', 'finalizing']
const SCAN_ERRORS = ['agent_offline', 'machine_key_missing', 'server_starting', 'dispatch_failed']
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'unknown'] as const

function groupKey(type: string, severity: string, messagePrefix: string) {
  return `${type}::${severity}::${messagePrefix}`
}

async function fetchJson(url: string) {
  const res = await fetch(url, { cache: 'no-store' })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

type AuditLog = {
  id: string
  action: string
  severity: string
  details: string | null
  createdAt: string
}

type PackageRow = {
  id: string
  name: string
  version: string
  status: string
  manager: string | null
}

type PortEntry = {
  id: string
  port: number
  proto: string
  service: string
  state: string
  lastSeen: string
}

function parseScanSummary(summary: any) {
  if (!summary) return null
  if (typeof summary === 'string') {
    try {
      return JSON.parse(summary)
    } catch {
      return summary
    }
  }
  return summary
}

// What the handbook lists, matching what the agent really watches
function getHandbookData(isWindows: boolean) {
  const loginThresholds = [
    { key: 'attemptsMedium', severity: 'medium' },
    { key: 'attemptsHigh', severity: 'high' },
    { key: 'attemptsCritical', severity: 'critical' }
  ]
  if (isWindows) {
    return {
      integrityPaths: [
        'C:\\Windows\\System32\\drivers\\etc (hosts)',
        'C:\\Windows\\System32\\GroupPolicy',
        'C:\\Windows\\System32\\Tasks',
        'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp'
      ],
      sshRules: [] as { setting: string; severity: string }[],
      loginThresholds
    }
  }
  return {
    integrityPaths: [
      '/etc',
      '/usr/bin',
      '/usr/sbin',
      '/usr/local/bin',
      '/usr/local/sbin',
      '/boot',
      '/usr/lib/systemd/system',
      '/root/.ssh/authorized_keys'
    ],
    sshRules: [
      { setting: 'PermitRootLogin yes', severity: 'critical' },
      { setting: 'PermitRootLogin prohibit-password', severity: 'low' },
      { setting: 'PasswordAuthentication yes', severity: 'medium' },
      { setting: 'PermitEmptyPasswords yes', severity: 'critical' }
    ],
    loginThresholds
  }
}

// Helper to detect Windows from osInfo JSON string
function parseIsWindows(osInfoRaw: string | null | undefined): boolean {
  if (!osInfoRaw) return false
  try {
    const parsed = typeof osInfoRaw === 'string' ? JSON.parse(osInfoRaw) : osInfoRaw
    const distro = (parsed?.distro || parsed?.Distro || '').toLowerCase()
    return distro.includes('windows')
  } catch {
    return false
  }
}

export default function VMSecurityDetailPage() {
  const params = useParams()
  const machineId = params?.id as string
  const t = useTranslations('securityDetail')
  const tSeverity = useTranslations('severity')
  const tChecks = useTranslations('securityChecks')
  const locale = useLocale()
  const dateLocale = locale === 'de' ? de : enUS
  const [loading, setLoading] = useState(true)
  const [packageLoading, setPackageLoading] = useState(true)
  const [groups, setGroups] = useState<EventGroup[]>([])
  const [groupEntries, setGroupEntries] = useState<Record<string, GroupEntry>>({})
  const [summary, setSummary] = useState<SecuritySummary | null>(null)
  // Bumped when the CVE lists have to be loaded again
  const [vulnerabilityVersion, setVulnerabilityVersion] = useState(0)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [packages, setPackages] = useState<PackageRow[]>([])
  const [packageQuery, setPackageQuery] = useState('')
  const [packageTotal, setPackageTotal] = useState(0)
  const [packageCounts, setPackageCounts] = useState<PackageCounts>({ total: 0, updateAvailable: 0, securityUpdates: 0 })
  const [packagesLoadingMore, setPackagesLoadingMore] = useState(false)
  const [ports, setPorts] = useState<PortEntry[]>([])
  const [portsExpanded, setPortsExpanded] = useState(false)
  const [vulnerabilitiesExpanded, setVulnerabilitiesExpanded] = useState(true)
  const [scanProgress, setScanProgress] = useState<{ progress: number; phase: string; etaSeconds: number | null; startedAt: string | null } | null>(null)
  const [scanReportExpanded, setScanReportExpanded] = useState(false)
  const [meta, setMeta] = useState<{ openEvents: number; lastScan?: string | null; hostname?: string; lastScanSummary?: any; osInfo?: string | null }>({ openEvents: 0 })
  const [securityEventsExpanded, setSecurityEventsExpanded] = useState(false)
  const [auditLogsExpanded, setAuditLogsExpanded] = useState(false)
  const [packagesExpanded, setPackagesExpanded] = useState(false)
  const [showHandbook, setShowHandbook] = useState(false)
  const [scanTriggering, setScanTriggering] = useState(false)
  const [scanFallbackStart, setScanFallbackStart] = useState<string | null>(null)
  const [resolving, setResolving] = useState(false)
  const [severityFilter, setSeverityFilter] = useState<'all' | 'important' | 'high-only'>('important')
  const [showAddModal, setShowAddModal] = useState(false)
  const [, forceUpdate] = useState(0) // For timestamp refresh
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; tone: 'success' | 'error' | 'info' }>>([])
  const [etaCountdown, setEtaCountdown] = useState<number | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const [expandedAllGroups, setExpandedAllGroups] = useState<Set<string>>(new Set())
  // Sequence numbers so that late responses never overwrite newer ones
  const requestSeq = useRef({ security: 0, groups: 0, events: 0, summary: 0, packages: 0 })
  const packageQueryRef = useRef('')
  const packagePageRef = useRef(1)
  const liveReloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastLiveReload = useRef(0)

  // Derived: detect OS and get OS-appropriate handbook content
  const isWindows = useMemo(() => parseIsWindows(meta.osInfo), [meta.osInfo])
  const handbookData = useMemo(() => getHandbookData(isWindows), [isWindows])

  // Auto-refresh timestamp display every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      forceUpdate(n => n + 1)
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  // Countdown for ETA while scan is running
  useEffect(() => {
    if (scanProgress?.etaSeconds != null) {
      setEtaCountdown(scanProgress.etaSeconds)
      setScanFallbackStart(null)
    } else {
      setEtaCountdown(null)
    }
  }, [scanProgress?.etaSeconds, scanProgress?.startedAt])

  useEffect(() => {
    if (etaCountdown === null) return
    const tick = setInterval(() => {
      setEtaCountdown((prev) => {
        if (prev === null) return null
        return prev > 0 ? prev - 1 : 0
      })
    }, 1000)
    return () => clearInterval(tick)
  }, [etaCountdown])

  const pushToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // A scan that was started but never reports progress must not spin forever
  useEffect(() => {
    if (!scanTriggering || scanProgress) return
    const timer = setTimeout(() => {
      pushToast(t('toasts.scanTimeout'), 'info')
      setScanTriggering(false)
    }, SCAN_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [scanTriggering, scanProgress, pushToast, t])

  const loadSecurity = useCallback(async () => {
    const seq = ++requestSeq.current.security
    try {
      const data = await fetchJson(`/api/vms/${machineId}/security`)
      if (seq !== requestSeq.current.security) return
      setAuditLogs(data.auditLogs || [])
      setPorts(data.ports || [])
      setMeta({
        openEvents: data.openEvents || 0,
        lastScan: data.lastScan?.createdAt || null,
        lastScanSummary: parseScanSummary(data.lastScan?.summary),
        hostname: data.machine?.hostname,
        osInfo: data.machine?.osInfo || null
      })
      if (data.scanProgress && data.scanProgress.phase !== 'failed') {
        setScanProgress({
          progress: data.scanProgress.progress ?? 0,
          phase: data.scanProgress.phase ?? 'running',
          etaSeconds: data.scanProgress.etaSeconds ?? null,
          startedAt: data.scanProgress.startedAt ?? null
        })
      } else {
        setScanProgress(null)
      }
      setScanFallbackStart(null)
    } catch (error) {
      console.error('Failed to fetch security detail', error)
    }
  }, [machineId])

  const loadGroups = useCallback(async () => {
    const seq = ++requestSeq.current.groups
    try {
      const data = await fetchJson(`/api/vms/${machineId}/security/events/groups`)
      if (seq !== requestSeq.current.groups) return
      setGroups(
        (data.groups as Omit<EventGroup, 'key'>[]).map((g) => ({
          ...g,
          key: groupKey(g.type, g.severity, g.messagePrefix)
        }))
      )
    } catch (error) {
      console.error('Failed to fetch security event groups', error)
    }
  }, [machineId])

  const loadGroupEvents = useCallback(async (group: EventGroup, cursor?: string) => {
    const seq = requestSeq.current.events
    const query = new URLSearchParams({
      type: group.type,
      severity: group.severity,
      prefix: group.messagePrefix,
      limit: '50'
    })
    if (cursor) query.set('cursor', cursor)

    const patch = (update: (entry: GroupEntry) => GroupEntry) => {
      if (seq !== requestSeq.current.events) return
      setGroupEntries((prev) => ({
        ...prev,
        [group.key]: update(prev[group.key] ?? { events: [], nextCursor: null, loading: false })
      }))
    }

    patch((entry) => ({ ...entry, loading: true }))
    try {
      const data = await fetchJson(`/api/vms/${machineId}/security/events?${query}`)
      const loaded: SecurityEvent[] = data.events || []
      patch((entry) => {
        const known = new Set((cursor ? entry.events : loaded).map((e) => e.id))
        const events = cursor
          ? [...entry.events, ...loaded.filter((e) => !known.has(e.id))]
          : [...entry.events.filter((e) => !known.has(e.id)), ...loaded]
        return { events, nextCursor: data.nextCursor ?? null, loading: false }
      })
    } catch (error) {
      console.error('Failed to fetch security events', error)
      patch((entry) => ({ ...entry, loading: false }))
    }
  }, [machineId])

  const discardGroupEvents = useCallback(() => {
    requestSeq.current.events++
    setGroupEntries({})
    setExpandedGroups(new Set())
    setExpandedAllGroups(new Set())
  }, [])

  const loadSummary = useCallback(async () => {
    const seq = ++requestSeq.current.summary
    try {
      const data = await fetchJson(`/api/vms/${machineId}/security/summary`)
      if (seq !== requestSeq.current.summary) return
      setSummary(data)
      setMeta((prev) => ({ ...prev, openEvents: data.openEvents || 0 }))
    } catch (error) {
      console.error('Failed to fetch security summary', error)
    }
  }, [machineId])

  const loadPackages = useCallback(async (page: number) => {
    const seq = ++requestSeq.current.packages
    setPackagesLoadingMore(page > 1)
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PACKAGE_PAGE_SIZE) })
      if (packageQueryRef.current) query.set('q', packageQueryRef.current)
      const data = await fetchJson(`/api/vms/${machineId}/packages?${query}`)
      if (seq !== requestSeq.current.packages) return
      packagePageRef.current = page
      setPackages((prev) => {
        if (page === 1) return data.packages
        const known = new Set(prev.map((p) => p.id))
        return [...prev, ...(data.packages as PackageRow[]).filter((p) => !known.has(p.id))]
      })
      setPackageTotal(data.pagination.total)
      setPackageCounts(data.counts)
    } catch (error) {
      console.error('Failed to fetch packages', error)
    } finally {
      if (seq === requestSeq.current.packages) {
        setPackageLoading(false)
        setPackagesLoadingMore(false)
      }
    }
  }, [machineId])

  // Server-side package search, debounced
  useEffect(() => {
    const query = packageQuery.trim()
    if (!machineId || query === packageQueryRef.current) return
    const timer = setTimeout(() => {
      packageQueryRef.current = query
      loadPackages(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [packageQuery, machineId, loadPackages])

  const refreshAllData = useCallback(async (options?: { showLoading?: boolean }) => {
    if (!machineId) return

    if (options?.showLoading) {
      setLoading(true)
      setPackageLoading(true)
    }

    discardGroupEvents()
    await Promise.all([
      loadSecurity().finally(() => setLoading(false)),
      loadGroups(),
      loadSummary(),
      loadPackages(1)
    ])
  }, [machineId, discardGroupEvents, loadSecurity, loadGroups, loadSummary, loadPackages])

  // Bundles bursts of live events into at most one reload per interval
  const scheduleLiveReload = useCallback(() => {
    if (liveReloadTimer.current) return
    const delay = Math.max(0, lastLiveReload.current + LIVE_RELOAD_INTERVAL_MS - Date.now())
    liveReloadTimer.current = setTimeout(() => {
      liveReloadTimer.current = null
      lastLiveReload.current = Date.now()
      loadGroups()
      loadSummary()
    }, delay)
  }, [loadGroups, loadSummary])

  useEffect(() => {
    return () => {
      if (liveReloadTimer.current) clearTimeout(liveReloadTimer.current)
      liveReloadTimer.current = null
    }
  }, [machineId])

  // WebSocket connection for real-time events
  useEffect(() => {
    if (!machineId) return

    let ws: WebSocket | null = null
    
    const connectWebSocket = async () => {
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const wsUrl = `${protocol}//${window.location.host}/ws/web`
        ws = new WebSocket(wsUrl)

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data)
            
            if (data.type === 'security_event' && data.machineId === machineId) {
              const live: SecurityEvent = data.event
              const key = groupKey(live.type, live.severity, live.message.split(':')[0].trim())
              setGroupEntries(prev => {
                const entry = prev[key]
                if (!entry) return prev
                const known = entry.events.some(e => e.id === live.id)
                const events = known
                  ? entry.events.map(e => (e.id === live.id ? live : e))
                  : [live, ...entry.events]
                return { ...prev, [key]: { ...entry, events } }
              })
              scheduleLiveReload()
            }
            
            // Handle new audit logs - check for duplicates by ID
            if (data.type === 'audit_log' && data.machineId === machineId) {
              setAuditLogs(prev => {
                const existingIndex = prev.findIndex(l => l.id === data.log.id)
                if (existingIndex >= 0) {
                  // Update existing log instead of adding duplicate
                  const updated = [...prev]
                  updated[existingIndex] = data.log
                  return updated
                }
                return [data.log, ...prev].slice(0, 50)
              })
            }

            // Handle scan completed - update lastScan timestamp and reload events
            if (data.type === 'scan_completed' && data.machineId === machineId) {
              setMeta(prev => ({
                ...prev,
                lastScan: data.timestamp || new Date().toISOString()
              }))
              setScanProgress(null)
              setScanFallbackStart(null)
              pushToast(t('toasts.scanCompleted'), 'success')
              refreshAllData()
              setVulnerabilityVersion(v => v + 1)
              setScanTriggering(false) // Stop animation when scan is complete
            }

            if (data.type === 'vulnerabilities_updated' && data.machineId === machineId) {
              loadSummary()
              setVulnerabilityVersion(v => v + 1)
            }

            if (data.type === 'scan_progress' && data.machineId === machineId && data.progress) {
              if (data.progress.phase === 'failed') {
                setScanProgress(null)
                setScanFallbackStart(null)
                setScanTriggering(false)
                pushToast(t('toasts.scanRunFailed'), 'error')
                loadSummary()
                return
              }
              setScanProgress({
                progress: data.progress.progress ?? 0,
                phase: data.progress.phase ?? 'running',
                etaSeconds: data.progress.etaSeconds ?? null,
                startedAt: data.progress.startedAt ?? null
              })
              setScanFallbackStart(null)
            }

            if (data.type === 'security_events_resolved' && data.machineId === machineId) {
              pushToast(t('toasts.eventsResolved'), 'info')
              refreshAllData()
            }
          } catch (e) {
            // Ignore parse errors for non-JSON messages
          }
        }

        ws.onerror = (error) => {
          console.error('WebSocket error:', error)
        }
      } catch (error) {
        console.error('Failed to connect WebSocket:', error)
      }
    }

    connectWebSocket()

    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close()
      }
    }
  }, [machineId, refreshAllData, loadSummary, scheduleLiveReload, pushToast, t])

  useEffect(() => {
    if (!machineId) return
    refreshAllData({ showLoading: true })
  }, [machineId, refreshAllData])

  const highestSeverity = useMemo(() => {
    if (!summary) return null
    return SEVERITY_ORDER.find(
      (level) => summary.highestSeverity === level || summary.vulnerabilities[level] > 0
    ) ?? null
  }, [summary])

  const allChecked = summary !== null && countFailedChecks(summary.checks) === 0
  const vulnerabilityCheck = summary?.checks.find((check) => check.id === 'vulnerabilities')
  const vulnerabilityReason = vulnerabilityReasonKey(vulnerabilityCheck?.detail ?? null, isWindows)

  const filteredGroups = useMemo(() => {
    if (severityFilter === 'all') return groups
    if (severityFilter === 'high-only') {
      return groups.filter((g) => g.severity === 'high' || g.severity === 'critical')
    }
    // 'important' = high + medium + critical (hide low)
    return groups.filter((g) => g.severity !== 'low')
  }, [groups, severityFilter])

  // Count of hidden low-severity events (by group)
  const hiddenLowCount = useMemo(() => {
    return groups.filter((g) => g.severity === 'low').reduce((s, g) => s + g.count, 0)
  }, [groups])

  const downloadPackagesCSV = async () => {
    let allPackages: PackageRow[]
    try {
      allPackages = (await fetchJson(`/api/vms/${machineId}/packages?all=true`)).packages
    } catch (error) {
      console.error('Failed to fetch packages for CSV export', error)
      pushToast(locale === 'de' ? 'CSV-Export fehlgeschlagen.' : 'CSV export failed.', 'error')
      return
    }

    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19)
    const user = 'VMMaintainer' // Could be made dynamic if user auth is available
    
    const headers = ['Package Name', 'Version', 'Status', 'Manager', 'Timestamp', 'User']
    const csvContent = [
      headers.join(','),
      ...allPackages.map(pkg => [
        `"${pkg.name}"`,
        `"${pkg.version}"`,
        `"${pkg.status}"`,
        `"${pkg.manager || ''}"`,
        `"${timestamp}"`,
        `"${user}"`
      ].join(','))
    ].join('\n')
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `packages-${machineId}-${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const triggerSecurityScan = async () => {
    if (!machineId || scanTriggering || scanProgress) return

    setScanTriggering(true)
    setScanFallbackStart(new Date().toISOString())

    const fail = (message: string) => {
      pushToast(message, 'error')
      setScanTriggering(false)
      setScanFallbackStart(null)
    }

    try {
      // The server sends the request to the agent itself
      const res = await fetch(`/api/machines/${machineId}/scan`, { method: 'POST' })
      if (res.ok) {
        pushToast(t('toasts.scanStarted'), 'success')
        return
      }
      const data = await res.json().catch(() => null)
      if (res.status === 403) fail(t('scanErrors.forbidden'))
      else if (res.status === 404) fail(t('scanErrors.notFound'))
      else fail(SCAN_ERRORS.includes(data?.error) ? t(`scanErrors.${data.error}`) : t('toasts.scanFailed'))
    } catch (error) {
      console.error('Scan trigger error:', error)
      fail(t('toasts.connectionError'))
    }
  }

  const resolveAllEvents = async () => {
    if (!machineId || resolving) return
    
    setResolving(true)
    try {
      const res = await fetch(`/api/vms/${machineId}/security/resolve`, {
        method: 'POST'
      })
      const data = await res.json()
      
      if (res.ok) {
        setMeta(prev => ({ ...prev, openEvents: 0 }))
        discardGroupEvents()
        loadGroups()
        loadSummary()
      } else {
        console.error('Failed to resolve events:', data.error)
      }
    } catch (error) {
      console.error('Error resolving events:', error)
    } finally {
      setResolving(false)
    }
  }

  const nextScanTime = useMemo(() => {
    if (!meta.lastScan) return null
    const lastScan = new Date(meta.lastScan)
    const nextScan = new Date(lastScan.getTime() + 30 * 60 * 1000) // 30 Minuten in Millisekunden
    return nextScan
  }, [meta.lastScan])

  const scanHelperText = useMemo(() => {
    if (!nextScanTime) {
      return t('handbook.sections.scanInterval.description')
    }
    const minutes = Math.ceil((nextScanTime.getTime() - Date.now()) / (1000 * 60))
    return minutes <= 0 ? t('lastScan.nextDue') : t('lastScan.nextIn', { minutes })
  }, [nextScanTime, t])

  const bannerProgress = useMemo(() => {
    if (scanProgress) return scanProgress
    if (scanTriggering && scanFallbackStart) {
      return {
        progress: 1,
        phase: 'starting',
        etaSeconds: null,
        startedAt: scanFallbackStart
      }
    }
    return null
  }, [scanProgress, scanTriggering, scanFallbackStart])

  return (
    <AppShell
      onAddAgent={() => setShowAddModal(true)}
    >
      {toasts.length > 0 && (
        <div className="fixed top-20 right-6 z-50 space-y-2 pointer-events-none">
          {toasts.map((toast) => {
            const toneClasses = toast.tone === 'success'
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-50'
              : toast.tone === 'error'
                ? 'border-rose-500/60 bg-rose-500/10 text-rose-50'
                : 'border-slate-700 bg-slate-900/80 text-slate-100'

            const icon =
              toast.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : toast.tone === 'error' ? (
                <ShieldAlert className="h-4 w-4 text-rose-300" />
              ) : (
                <Info className="h-4 w-4 text-cyan-200" />
              )

            return (
              <div
                key={toast.id}
                className={cn(
                  "rounded-lg border px-4 py-3 shadow-lg backdrop-blur flex items-start gap-3 min-w-[280px] max-w-sm pointer-events-auto",
                  toneClasses
                )}
              >
                <div className="mt-0.5">{icon}</div>
                <div className="flex-1 text-sm leading-relaxed">
                  {toast.message}
                </div>
                <button
                  onClick={() => dismissToast(toast.id)}
                  className="text-xs text-slate-300 hover:text-white"
                  aria-label={t('buttons.close')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => window.history.back()}
              className="h-10 w-10 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-all flex items-center justify-center"
              title={t('buttons.close')}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-400 font-mono">
                {t('header.eyebrow')}
              </p>
              <h2 className="text-xl font-semibold text-white">
                {t('header.title')} {meta.hostname || 'VM'}
              </h2>
            </div>
          </div>
          <div className="flex gap-2">
            <StatusBadge
              icon={<ShieldAlert className="h-4 w-4" />}
              label={t('header.openEvents', { count: meta.openEvents })}
              tone={meta.openEvents > 0 ? 'warn' : allChecked ? 'good' : 'info'}
            />
            {summary && (
              <StatusBadge
                icon={highestSeverity === null && allChecked ? <ShieldCheck className="h-4 w-4" /> : <ListChecks className="h-4 w-4" />}
                label={
                  highestSeverity
                    ? t('header.severity', { severity: tSeverity(highestSeverity) })
                    : allChecked ? t('header.noIssues') : t('header.incomplete')
                }
                tone={highestSeverity === 'critical' || highestSeverity === 'high' ? 'warn' : highestSeverity === null && allChecked ? 'good' : 'info'}
              />
            )}
          </div>
        </div>

        {bannerProgress && (
          <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/5 p-4 shadow-[0_0_25px_rgba(34,211,238,0.15)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-cyan-100">
                <ShieldAlert className="h-4 w-4" />
                <span className="text-sm font-semibold">{t('handbook.sections.scanInterval.title')}</span>
                <span className="text-xs uppercase tracking-[0.16em] px-2 py-1 rounded-full border border-cyan-400/40 bg-cyan-400/10">
                  {SCAN_PHASES.includes(bannerProgress.phase) ? t(`liveScan.phase.${bannerProgress.phase}`) : bannerProgress.phase}
                </span>
              </div>
              <div className="text-xs text-slate-200">
                {etaCountdown !== null
                  ? t('liveScan.eta', { seconds: etaCountdown })
                  : t('liveScan.running')}
              </div>
            </div>
            <div className="mt-3 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, bannerProgress.progress || 0))}%` }}
              />
            </div>
          </div>
        )}

        {summary && <SecurityChecks checks={summary.checks} isWindows={isWindows} />}

        {loading ? (
          <div className="text-slate-400 text-sm">{t('emptyStates.events.hint')}</div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 space-y-4">
              <ExpandableSectionCard
                title={t('sections.scanReport')}
                icon={<ActivitySquare className="h-4 w-4" />}
                helper={meta.lastScan ? t('labels.timestamp') : t('emptyStates.events.detail')}
                expanded={scanReportExpanded}
                onToggle={() => setScanReportExpanded(!scanReportExpanded)}
              >
                {meta.lastScan ? (
                  <div className="space-y-3 text-sm text-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-300">{t('sections.scanReport')}</span>
                      <span className="text-xs text-slate-400">
                        {formatDistanceToNow(new Date(meta.lastScan), { locale: dateLocale })} ago
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <SummaryTile label={t('labels.package')} value={meta.lastScanSummary?.total ?? '—'} />
                      <SummaryTile label={t('packageStatus.updateAvailable')} value={meta.lastScanSummary?.updates ?? '—'} />
                      <SummaryTile label={t('packageStatus.securityUpdate')} value={meta.lastScanSummary?.securityUpdates ?? '—'} />
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#0C121A]/60 p-3 space-y-2">
                      <div className="text-xs uppercase tracking-[0.16em] text-slate-400">
                        {t('labels.pathsScanned')}
                      </div>
                      {Array.isArray(meta.lastScanSummary?.paths) && meta.lastScanSummary.paths.length > 0 ? (
                        <ul className="text-xs text-slate-200 space-y-1">
                          {meta.lastScanSummary.paths.map((p: string) => (
                            <li key={p} className="truncate">• {p}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-xs text-slate-400">{t('labels.pathsScannedEmpty')}</div>
                      )}
                    </div>
                  </div>
                ) : (
                  <EmptyHint text={t('emptyStates.packages.hint')} detail={t('emptyStates.packages.detail')} />
                )}
              </ExpandableSectionCard>

              <ExpandableSectionCard
                title={summary && vulnerabilityCheck?.status !== 'unavailable'
                  ? `${t('sections.vulnerabilities')} (${summary.vulnerabilities.total})`
                  : t('sections.vulnerabilities')}
                icon={<ShieldAlert className="h-4 w-4" />}
                helper={t('tooltips.vulnerabilities')}
                expanded={vulnerabilitiesExpanded}
                onToggle={() => setVulnerabilitiesExpanded(!vulnerabilitiesExpanded)}
                badge={summary && summary.vulnerabilities.total > 0 ? (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none px-2 py-0.5">
                    {summary.vulnerabilities.total}
                  </span>
                ) : null}
                actionButton={
                  summary && summary.vulnerabilities.total > 0 ? (
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-slate-200 pointer-events-none">
                      <span className="px-2 py-1 rounded border border-rose-500/60 bg-rose-500/10">
                        {tSeverity('critical')}: {summary.vulnerabilities.critical}
                      </span>
                      <span className="px-2 py-1 rounded border border-amber-500/60 bg-amber-500/10">
                        {tSeverity('high')}: {summary.vulnerabilities.high}
                      </span>
                    </div>
                  ) : null
                }
              >
                {summary && (vulnerabilityCheck?.status === 'unavailable' ? (
                  <p className="text-sm text-slate-300">
                    {vulnerabilityReason ? tChecks(vulnerabilityReason) : tChecks('status.unavailable')}
                  </p>
                ) : (
                  <VulnerablePackages
                    machineId={machineId}
                    version={vulnerabilityVersion}
                    unfixed={summary.vulnerabilities.unfixed}
                    restartPending={summary.restartPending}
                    checked={vulnerabilityCheck?.status === 'ok'}
                  />
                ))}
              </ExpandableSectionCard>

              <ExpandableSectionCard
                title={t('sections.securityEvents')}
                icon={<ShieldCheck className="h-4 w-4" />}
                helper={t('tooltips.fileIntegrity')}
                expanded={securityEventsExpanded}
                onToggle={() => setSecurityEventsExpanded(!securityEventsExpanded)}
                badge={meta.openEvents > 0 ? (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none px-2 py-0.5">
                    {meta.openEvents}
                  </span>
                ) : null}
                actionButton={
                  <div className="flex items-center gap-2">
                    {meta.openEvents > 0 && (
                      <button
                        onClick={(e) => { e.stopPropagation(); resolveAllEvents(); }}
                        disabled={resolving}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10 transition-colors disabled:opacity-50 pointer-events-auto"
                        title={locale === 'de' ? 'Alle Events als gelesen markieren' : 'Mark all events as read'}
                      >
                        <CheckCircle2 className={`h-3 w-3 ${resolving ? 'animate-spin' : ''}`} />
                        {resolving ? (locale === 'de' ? 'Wird markiert...' : 'Marking...') : (locale === 'de' ? 'Alle gelesen' : 'Mark all read')}
                      </button>
                    )}
                    <button
                      onClick={(e) => { e.stopPropagation(); setShowHandbook(true); }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-cyan-500/50 text-cyan-300 hover:bg-cyan-500/10 transition-colors pointer-events-auto"
                      title={t('buttons.handbook')}
                    >
                      <BookOpen className="h-3 w-3" />
                      {t('buttons.handbook')}
                    </button>
                  </div>
                }
              >
                {groups.length === 0 ? (
                  <EmptyHint
                    text={t('emptyStates.events.hint')}
                    detail={t('emptyStates.events.detail')}
                  />
                ) : (
                  <div className="space-y-3">
                    {/* Severity Filter Bar */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <Filter className="h-3.5 w-3.5 text-slate-400" />
                      {(['important', 'all', 'high-only'] as const).map((level) => {
                        const labels = {
                          all: t('filters.all'),
                          important: t('filters.important'),
                          'high-only': t('filters.highOnly')
                        }
                        return (
                          <button
                            key={level}
                            onClick={() => setSeverityFilter(level)}
                            className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                              severityFilter === level
                                ? 'border-cyan-500 text-cyan-200 bg-cyan-500/15'
                                : 'border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                            }`}
                          >
                            {labels[level]}
                          </button>
                        )
                      })}
                      {hiddenLowCount > 0 && severityFilter !== 'all' && (
                        <span className="text-xs text-slate-500 ml-1">
                          ({hiddenLowCount} {t('filters.hiddenLow')})
                        </span>
                      )}
                    </div>

                    {filteredGroups.length === 0 ? (
                      <p className="text-sm text-slate-500 text-center py-4">
                        {t('filters.noMatch')}
                      </p>
                    ) : (
                      <>
                        {filteredGroups.map((group) => {
                          const isExpanded = expandedGroups.has(group.key)
                          const isResolved = group.latestStatus === 'resolved'
                          const entry = groupEntries[group.key]
                          const toggleExpand = () => {
                            if (!isExpanded && !entry?.loading && !entry?.events.length) {
                              loadGroupEvents(group)
                            }
                            setExpandedGroups(prev => {
                              const next = new Set(prev)
                              if (next.has(group.key)) next.delete(group.key)
                              else next.add(group.key)
                              return next
                            })
                          }
                          return (
                            <div
                              key={group.key}
                              className={`rounded-lg border overflow-hidden ${
                                isResolved
                                  ? 'border-slate-800/50 bg-[#0C121A]/40 opacity-60'
                                  : 'border-slate-800 bg-[#0C121A]/80'
                              }`}
                            >
                              {/* Group header row */}
                              <div className="p-3 flex items-start gap-3">
                                <SeverityPill severity={group.severity} />
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm font-medium break-all ${isResolved ? 'text-slate-400' : 'text-white'}`}>
                                    {group.messagePrefix}
                                    {group.count > 1 && (
                                      <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-700 text-slate-300">
                                        ×{group.count}
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    {group.type} • {formatDistanceToNow(new Date(group.latestCreatedAt), { locale: dateLocale })} ago •{' '}
                                    <span className={isResolved ? 'text-emerald-400' : 'text-amber-400'}>
                                      {isResolved ? '✓ Read' : group.latestStatus}
                                    </span>
                                  </p>
                                </div>
                                {group.count > 1 && (
                                  <button
                                    onClick={toggleExpand}
                                    className="shrink-0 text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
                                  >
                                    {isExpanded ? (
                                      <><ChevronUp className="h-3 w-3" />{t('pagination.groupCollapse')}</>
                                    ) : (
                                      <><ChevronDown className="h-3 w-3" />{t('pagination.groupExpand')}</>
                                    )}
                                  </button>
                                )}
                              </div>
                              {/* Expanded events */}
                              {isExpanded && entry && (
                                <div className="border-t border-slate-800/60 divide-y divide-slate-800/40">
                                  {(() => {
                                    const showAll = expandedAllGroups.has(group.key)
                                    const visible = showAll ? entry.events : entry.events.slice(0, 3)
                                    const remaining = group.count - 3
                                    return (
                                      <>
                                        {visible.map((evt) => (
                                          <div key={evt.id} className="px-3 py-2 pl-11">
                                            <p className="text-xs text-slate-300 break-all leading-relaxed">
                                              → {evt.message}
                                            </p>
                                            <p className="text-[10px] text-slate-500 mt-0.5">
                                              {formatDistanceToNow(new Date(evt.createdAt), { locale: dateLocale })} ago
                                            </p>
                                          </div>
                                        ))}
                                        {entry.loading && entry.events.length === 0 && (
                                          <p className="px-3 py-2 pl-11 text-xs text-slate-500">
                                            {locale === 'de' ? 'Lädt…' : 'Loading…'}
                                          </p>
                                        )}
                                        {!showAll && remaining > 0 && entry.events.length > 0 && (
                                          <div className="px-3 py-2 pl-11">
                                            <button
                                              onClick={() => setExpandedAllGroups(prev => {
                                                const next = new Set(prev)
                                                next.add(group.key)
                                                return next
                                              })}
                                              className="text-xs text-cyan-400 hover:text-cyan-200 transition-colors underline underline-offset-2"
                                            >
                                              … und {remaining} weitere anzeigen
                                            </button>
                                          </div>
                                        )}
                                        {showAll && entry.nextCursor && (
                                          <div className="px-3 py-2 pl-11">
                                            <LoadMoreButton
                                              loading={entry.loading}
                                              locale={locale}
                                              onClick={() => loadGroupEvents(group, entry.nextCursor ?? undefined)}
                                            />
                                          </div>
                                        )}
                                        {showAll && entry.events.length > 3 && (
                                          <div className="px-3 py-2 pl-11">
                                            <button
                                              onClick={() => setExpandedAllGroups(prev => {
                                                const next = new Set(prev)
                                                next.delete(group.key)
                                                return next
                                              })}
                                              className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
                                            >
                                              Weniger anzeigen
                                            </button>
                                          </div>
                                        )}
                                      </>
                                    )
                                  })()}
                                </div>
                              )}
                            </div>
                          )
                        })}

                      </>
                    )}
                  </div>
                )}
              </ExpandableSectionCard>

              <ExpandableSectionCard
                title={t('sections.auditLogs')}
                icon={<TerminalSquare className="h-4 w-4" />}
                helper={t('tooltips.authMonitoring')}
                expanded={auditLogsExpanded}
                onToggle={() => setAuditLogsExpanded(!auditLogsExpanded)}
                badge={auditLogs.length > 0 ? (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-slate-600 text-white text-[10px] font-bold leading-none px-2 py-0.5">
                    {auditLogs.length}
                  </span>
                ) : null}
              >
                {auditLogs.length === 0 ? (
                  <EmptyHint
                    text={t('emptyStates.logs.hint')}
                    detail={t('emptyStates.logs.detail')}
                  />
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-slate-800 bg-[#0C121A]/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-white font-medium">{log.action}</span>
                          <span className="text-xs text-slate-400">
                            {formatDistanceToNow(new Date(log.createdAt), { locale: dateLocale })} ago
                          </span>
                        </div>
                        {log.details && (
                          <p className="text-xs text-slate-300 mt-1 break-words">
                            {log.details}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </ExpandableSectionCard>
            </div>

            <div className="space-y-4">
              <SectionCard 
                title={t('lastScan.title')}
                icon={<ActivitySquare className="h-4 w-4" />}
                helper={scanHelperText}
              >
                {meta.lastScan ? (
                  <div className="text-sm text-slate-200">
                    {t('lastScan.performed', { distance: formatDistanceToNow(new Date(meta.lastScan), { addSuffix: true, locale: dateLocale }) })}
                  </div>
                ) : (
                  <div className="text-sm text-slate-400">{t('lastScan.none')}</div>
                )}
                <div className="mt-3 space-y-2">
                  <button
                  onClick={triggerSecurityScan}
                  disabled={scanTriggering || !!scanProgress}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-cyan-500/50 bg-cyan-500/10 text-sm text-cyan-300 hover:bg-cyan-500/20 hover:border-cyan-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`h-4 w-4 ${scanTriggering ? 'animate-spin' : ''}`} />
                  {scanTriggering
                    ? t('scanButton.starting')
                    : bannerProgress
                      ? t('liveScan.running')
                      : t('scanButton.start')}
                </button>
                {bannerProgress && (
                  <p className="text-xs text-slate-400">
                    {t('scanButton.disabled')}
                  </p>
                )}
              </div>
            </SectionCard>
            </div>
          </div>
        )}

        <ExpandableSectionCard
          title={`${t('sections.packages')}${packageCounts.total > 0 ? ` (${packageCounts.total})` : ''}`}
          icon={<PackageSearch className="h-4 w-4" />}
          expanded={packagesExpanded}
          onToggle={() => setPackagesExpanded(!packagesExpanded)}
          badge={
            packageCounts.updateAvailable + packageCounts.securityUpdates > 0
              ? (
                <span className="ml-1 inline-flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none px-2 py-0.5">
                  {packageCounts.updateAvailable + packageCounts.securityUpdates}
                </span>
              )
              : null
          }
        >
          {packageLoading ? (
            <div className="text-sm text-slate-400">{t('emptyStates.packages.hint')}</div>
          ) : packageCounts.total === 0 ? (
            <EmptyHint
              text={t('emptyStates.packages.hint')}
              detail={t('emptyStates.packages.detail')}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1">
                  <input
                    type="search"
                    value={packageQuery}
                    onChange={(e) => setPackageQuery(e.target.value)}
                    placeholder={locale === 'de' ? 'Pakete durchsuchen (Name, Version, Status, Manager)' : 'Search packages (name, version, status, manager)'}
                    className="w-full rounded-lg border border-slate-700 bg-[#0d141d] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                  <div className="text-xs text-slate-400 min-w-[120px] text-right">
                    {packageTotal}/{packageCounts.total} {locale === 'de' ? 'Pakete' : 'packages'}
                  </div>
                </div>
                <button
                  onClick={downloadPackagesCSV}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-[#0d141d] text-sm text-slate-300 hover:border-cyan-500 hover:text-cyan-100 transition-colors"
                  title={locale === 'de' ? 'Packages als CSV herunterladen' : 'Download packages as CSV'}
                >
                  <Download className="h-4 w-4" />
                  CSV
                </button>
              </div>
              <div className="max-h-[80vh] overflow-auto space-y-2 pr-1">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-lg border border-slate-800 bg-[#0C121A]/80 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0">
                        <p className="text-sm text-white font-medium truncate">{pkg.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {pkg.version} {pkg.manager ? `• ${pkg.manager}` : ''}
                        </p>
                      </div>
                      <PackagePill status={pkg.status} t={t} locale={locale} />
                    </div>
                    {pkg.status === 'security_update' && <PackageActionHint pkg={pkg} t={t} locale={locale} />}
                  </div>
                ))}
                {packages.length < packageTotal && (
                  <LoadMoreButton
                    loading={packagesLoadingMore}
                    locale={locale}
                    onClick={() => loadPackages(packagePageRef.current + 1)}
                  />
                )}
              </div>
            </div>
          )}
        </ExpandableSectionCard>

        {/* Open Ports Section */}
        <ExpandableSectionCard
          title={`${t('sections.ports')}${ports.length > 0 ? ` (${ports.length})` : ''}`}
          icon={
            <svg xmlns="http://www.w3.org/2000/svg" height="16px" viewBox="0 -960 960 960" width="16px" fill="currentColor" className="h-4 w-4">
              <path d="M440-440q17 0 28.5-11.5T480-480q0-17-11.5-28.5T440-520q-17 0-28.5 11.5T400-480q0 17 11.5 28.5T440-440ZM280-120v-80l240-40v-445q0-15-9-27t-23-14l-208-34v-80l220 36q44 8 72 41t28 77v512l-320 54Zm-160 0v-80h80v-560q0-34 23.5-57t56.5-23h400q34 0 57 23t23 57v560h80v80H120Zm160-80h400v-560H280v560Z"/>
            </svg>
          }
          helper={t('tooltips.fileIntegrity')}
          expanded={portsExpanded}
          onToggle={() => setPortsExpanded(!portsExpanded)}
        >
          {ports.length === 0 ? (
            <EmptyHint
              text={t('emptyStates.ports.hint')}
              detail={t('emptyStates.ports.detail')}
            />
          ) : (
            <div className="overflow-auto max-h-[480px]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#0d141b] z-10">
                  <tr className="border-b border-slate-800 text-slate-300">
                    <th className="text-left py-2 px-3 font-semibold w-24">{t('labels.port')}</th>
                    <th className="text-left py-2 px-3 font-semibold w-32">{t('labels.protocol')}</th>
                    <th className="text-left py-2 px-3 font-semibold">{t('labels.service')}</th>
                    <th className="text-left py-2 px-3 font-semibold">{t('labels.description')}</th>
                    <th className="text-left py-2 px-3 font-semibold w-24">{t('portIdentification.risk')}</th>
                    <th className="text-left py-2 px-3 font-semibold w-32">{t('labels.state')}</th>
                    <th className="text-left py-2 px-3 font-semibold w-40">{t('labels.timestamp')}</th>
                  </tr>
                </thead>
                <tbody>
                  {ports.map((port) => {
                    const info: PortLookupResult | null = lookupPort(port.port, port.proto, port.service)
                    const isGuess = info?.confidence === 'guess'
                    const isIdentified = info?.confidence === 'identified'
                    return (
                    <tr key={port.id} className="border-b border-slate-800 hover:bg-slate-900/60 text-slate-200">
                      <td className="py-2 px-3 font-mono">{port.port}</td>
                      <td className="py-2 px-3">
                        <span className={cn(
                          "px-2 py-1 rounded text-xs font-medium border",
                          port.proto === 'tcp'
                            ? "bg-cyan-500/10 text-cyan-100 border-cyan-400/30"
                            : "bg-purple-500/10 text-purple-100 border-purple-400/30"
                        )}>
                          {port.proto.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "text-slate-200",
                            isGuess && "italic text-slate-300",
                            isIdentified && "text-cyan-200"
                          )}>
                            {info ? info.name : port.service}
                          </span>
                          {isGuess && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium border bg-amber-500/10 text-amber-300 border-amber-400/30" title={t('portIdentification.guessTooltip')}>
                              {t('portIdentification.guess')}
                            </span>
                          )}
                          {isIdentified && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium border bg-cyan-500/10 text-cyan-300 border-cyan-400/30" title={t('portIdentification.identifiedTooltip')}>
                              {t('portIdentification.identified')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-400 text-xs max-w-[240px] truncate" title={info?.description ?? ''}>
                        {info?.description ?? '–'}
                      </td>
                      <td className="py-2 px-3">
                        {info?.risk && (
                          <span className={cn(
                            "px-2 py-1 rounded text-xs font-medium border",
                            riskBadgeColors(info.risk)
                          )}>
                            {t(`portIdentification.riskLevel.${info.risk}`)}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-1 bg-emerald-500/10 text-emerald-100 border border-emerald-400/30 rounded text-xs font-medium">
                          {port.state}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-400 text-xs">
                        {formatDistanceToNow(new Date(port.lastSeen), { addSuffix: true, locale: dateLocale })}
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ExpandableSectionCard>
      </div>

      {/* Security Handbuch Modal */}
      {showHandbook && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0A0F16] border border-slate-700 rounded-xl max-w-3xl w-full max-h-[85vh] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <div className="flex items-center gap-2 text-cyan-200">
                <BookOpen className="h-5 w-5" />
                <h2 className="text-lg font-semibold">{t('handbook.title')}</h2>
              </div>
              <button
                onClick={() => setShowHandbook(false)}
                className="h-8 w-8 rounded-lg border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(85vh-4rem)] space-y-6">
              
              {/* File integrity */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" />
                  {t('handbook.sections.fileIntegrity.title')}
                </h3>
                <p className="text-sm text-slate-300">
                  {isWindows ? t('handbook.sections.fileIntegrity.descriptionWindows') : t('handbook.sections.fileIntegrity.description')}
                </p>
                <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                  <p className="text-xs text-slate-400 mb-2 font-medium">{t('handbook.sections.fileIntegrity.paths')}:</p>
                  <div className={cn('gap-1 text-xs font-mono text-slate-300 break-all', isWindows ? 'space-y-1' : 'grid grid-cols-2')}>
                    {handbookData.integrityPaths.map((path) => (
                      <span key={path}>{path}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* SSH configuration */}
              <div className="space-y-3 pt-2 border-t border-slate-700">
                <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                  <ListChecks className="h-4 w-4" />
                  {t('handbook.sections.sshConfig.title')}
                </h3>
                <p className="text-sm text-slate-300">
                  {isWindows ? t('handbook.sections.sshConfig.descriptionWindows') : t('handbook.sections.sshConfig.description')}
                </p>
                {handbookData.sshRules.length > 0 && (
                  <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700 space-y-1 text-xs">
                    {handbookData.sshRules.map((rule) => (
                      <div key={rule.setting} className="flex justify-between gap-3">
                        <span className="font-mono text-slate-300">{rule.setting}</span>
                        <span className="text-slate-400">{tSeverity(rule.severity)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Logins */}
              <div className="space-y-3 pt-2 border-t border-slate-700">
                <h3 className="text-sm font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  {t('handbook.sections.logins.title')}
                </h3>
                <p className="text-sm text-slate-300">
                  {isWindows ? t('handbook.sections.logins.descriptionWindows') : t('handbook.sections.logins.description')}
                </p>
                <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700 space-y-1 text-xs">
                  {handbookData.loginThresholds.map((threshold) => (
                    <div key={threshold.key} className="flex justify-between gap-3">
                      <span className="text-slate-300">{t(`handbook.sections.logins.${threshold.key}`)}</span>
                      <span className="text-slate-400">{tSeverity(threshold.severity)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* CVE check */}
              <div className="space-y-3 pt-2 border-t border-slate-700">
                <h3 className="text-sm font-semibold text-cyan-200 uppercase tracking-wider flex items-center gap-2">
                  <PackageSearch className="h-4 w-4" />
                  {t('handbook.sections.cve.title')}
                </h3>
                <p className="text-sm text-slate-300">{t('handbook.sections.cve.description')}</p>
                <p className="text-sm text-slate-300">{t('handbook.sections.cve.coverage')}</p>
              </div>

              {/* Scan interval */}
              <div className="space-y-3 pt-2 border-t border-slate-700">
                <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                  <ActivitySquare className="h-4 w-4" />
                  {t('handbook.sections.scanInterval.title')}
                </h3>
                <p className="text-sm text-slate-300">{t('handbook.sections.scanInterval.description')}</p>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Add Agent Modal */}
      {showAddModal && (
        <AddAgentModal onClose={() => setShowAddModal(false)} />
      )}
    </AppShell>
  )
}

function LoadMoreButton({ loading, locale, onClick }: { loading: boolean; locale: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="text-xs text-cyan-400 hover:text-cyan-200 transition-colors underline underline-offset-2 disabled:opacity-50"
    >
      {loading ? (locale === 'de' ? 'Lädt…' : 'Loading…') : (locale === 'de' ? 'Mehr laden' : 'Load more')}
    </button>
  )
}

function SectionCard({
  title,
  icon,
  children,
  helper,
  badge
}: {
  title: string
  icon: ReactNode
  children: ReactNode
  helper?: string
  badge?: ReactNode
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A0F16]/80 p-4 space-y-3 shadow-[0_0_30px_rgba(0,243,255,0.06)]">
      <div className="flex items-center gap-2 text-sm text-slate-200">
        {icon}
        <span className="font-semibold">{title}</span>
        {badge}
        {helper && (
          <div className="relative group">
            <Info className="h-3.5 w-3.5 text-cyan-300 cursor-help" />
            <div className="absolute left-0 top-full mt-1 w-64 p-2 bg-slate-800 text-xs text-slate-300 rounded-md border border-slate-700 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
              {helper}
            </div>
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

function ExpandableSectionCard({
  title,
  icon,
  children,
  helper,
  expanded,
  onToggle,
  actionButton,
  badge
}: {
  title: string
  icon: ReactNode
  children: ReactNode
  helper?: string
  expanded: boolean
  onToggle: () => void
  actionButton?: ReactNode
  badge?: ReactNode
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A0F16]/80 shadow-[0_0_30px_rgba(0,243,255,0.06)]">
      <div
        onClick={onToggle}
        className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 text-sm text-slate-200">
          {icon}
          <span className="font-semibold">{title}</span>
          {badge}
          {helper && (
            <div className="relative group">
              <Info className="h-3.5 w-3.5 text-cyan-300 cursor-help" />
              <div className="absolute left-0 top-full mt-1 w-64 p-2 bg-slate-800 text-xs text-slate-300 rounded-md border border-slate-700 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
                {helper}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {actionButton}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400 pointer-events-none" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 pointer-events-none" />
          )}
        </div>
      </div>
      {expanded && (
        <div className="px-4 pb-4">
          {children}
        </div>
      )}
    </div>
  )
}

function EmptyHint({ text, detail }: { text: string; detail: string }) {
  return (
    <div className="text-sm text-slate-300 space-y-1">
      <div className="font-medium text-white/90">{text}</div>
      <p className="text-xs text-slate-400 leading-relaxed">{detail}</p>
    </div>
  )
}

function PackagePill({ status, t, locale }: { status: string; t?: any; locale?: string }) {
  const tone =
    status === 'security_update'
      ? 'border-rose-500/60 text-rose-200 bg-rose-500/10'
      : status === 'update_available'
        ? 'border-amber-400/60 text-amber-200 bg-amber-500/10'
        : 'border-emerald-500/60 text-emerald-200 bg-emerald-500/10'
  
  const label =
    status === 'security_update'
      ? t?.('packageStatus.securityUpdate') || 'Security Update'
      : status === 'update_available'
        ? t?.('packageStatus.updateAvailable') || 'Update verfügbar'
        : t?.('packageStatus.current') || 'Aktuell'
  
  const helper =
    status === 'security_update'
      ? locale === 'de' ? 'Vom Paket-Manager als sicherheitsrelevant markiert. Bitte aktualisieren.' : 'Marked as security-relevant by the package manager. Please update.'
      : status === 'update_available'
        ? locale === 'de' ? 'Es gibt eine nicht-sicherheitskritische neue Version.' : 'A non-critical update is available.'
        : locale === 'de' ? 'Dieses Paket ist auf dem erwarteten Stand.' : 'This package is at the expected level.'
  
  return (
    <span
      className={`text-[11px] uppercase tracking-[0.2em] px-2 py-1 rounded-full border ${tone}`}
      title={helper}
    >
      {label}
    </span>
  )
}

function PackageActionHint({ pkg, t, locale }: { pkg: PackageRow; t?: any; locale?: string }) {
  const manager = pkg.manager?.toLowerCase()

  let commandLabel = locale === 'de' ? 'Empfohlene Aktion' : 'Recommended action'
  let command = ''

  if (manager === 'apt') {
    commandLabel = t?.('packageActions.updateManagers.apt') || (locale === 'de' ? 'Mit apt aktualisieren' : 'Update with apt')
    command = `sudo apt-get update && sudo apt-get install --only-upgrade ${pkg.name}`
  } else if (manager === 'yum') {
    commandLabel = t?.('packageActions.updateManagers.yum') || (locale === 'de' ? 'Mit yum aktualisieren' : 'Update with yum')
    command = `sudo yum update ${pkg.name}`
  } else if (manager === 'dnf') {
    commandLabel = t?.('packageActions.updateManagers.dnf') || (locale === 'de' ? 'Mit dnf aktualisieren' : 'Update with dnf')
    command = `sudo dnf upgrade ${pkg.name}`
  } else if (manager === 'pacman') {
    commandLabel = t?.('packageActions.updateManagers.pacman') || (locale === 'de' ? 'Mit pacman aktualisieren' : 'Update with pacman')
    command = `sudo pacman -Syu ${pkg.name}`
  } else if (manager === 'choco' || manager === 'chocolatey') {
    commandLabel = t?.('packageActions.updateManagers.choco') || (locale === 'de' ? 'Mit Chocolatey aktualisieren' : 'Update with Chocolatey')
    command = `choco upgrade ${pkg.name} -y`
  } else if (manager === 'winget') {
    commandLabel = t?.('packageActions.updateManagers.winget') || (locale === 'de' ? 'Mit winget aktualisieren' : 'Update with winget')
    command = `winget upgrade ${pkg.name}`
  } else if (manager === 'wmic' || manager === 'windows_update') {
    commandLabel = t?.('packageActions.updateManagers.windowsUpdate') || (locale === 'de' ? 'Über Windows Update aktualisieren' : 'Update via Windows Update')
    command = ''
  }

  return (
    <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="text-[11px] uppercase tracking-[0.14em] text-amber-200 font-semibold">
        {t?.('packageActions.whySecurityUpdate') || (locale === 'de' ? 'Warum "Security Update"?' : 'Why "Security Update"?')}
      </div>
      <p className="mt-2 text-xs text-slate-200 leading-relaxed">
        {t?.('packageActions.securityUpdateExplanation') || (locale === 'de' ? 'Dieses Paket hat laut Paketquelle eine als sicherheitsrelevant markierte Aktualisierung. Der Agent zeigt es, bis die neueste abgesicherte Version installiert ist.' : 'This package has a security-relevant update according to the package source. The agent displays it until the latest secured version is installed.')}
      </p>
      {command && (
        <div className="mt-3 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.12em] text-slate-300">{commandLabel}</div>
          <code className="block w-full overflow-x-auto text-xs text-cyan-100 bg-slate-900 border border-slate-700 px-2 py-1 rounded">
            {command}
          </code>
          <p className="text-[11px] text-slate-400">
            {t?.('packageActions.afterUpdate') || (locale === 'de' ? 'Nach dem Update sendet der Agent beim nächsten Sync den neuen Paketstatus.' : 'After the update, the agent will send the new package status on the next sync.')}
          </p>
        </div>
      )}
    </div>
  )
}

function SummaryTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-[#0C121A]/70 p-3">
      <div className="text-xs uppercase tracking-[0.16em] text-slate-400">{label}</div>
      <div className="text-lg font-semibold text-white mt-1">{value}</div>
    </div>
  )
}
