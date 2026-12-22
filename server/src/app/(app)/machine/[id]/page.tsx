'use client'

import { useEffect, useState, useRef, FormEvent, type ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { 
  ArrowLeft, 
  Cpu,
  MemoryStick,
  HardDrive,
  Clock,
  Terminal as TerminalIcon,
  RefreshCw,
  Download,
  Power,
  Activity,
  CheckCircle2,
  AlertCircle,
  Trash2,
  PackageCheck,
  Save,
  Link2,
  ExternalLink,
  BookOpen,
  ChevronDown,
  ShieldAlert
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { de, enUS } from 'date-fns/locale'
import type { SecuritySummary } from '@/components/SecurityChecks'
import { useTranslations, useLocale } from 'next-intl'
import { cn, formatBytes, formatUptime } from '@/lib/utils'
import CommandLogDialog from '@/components/CommandLogDialog'
import { useRealtime, useRealtimeMessages } from '@/components/RealtimeProvider'
import CriticalCommandDialog from '@/components/CriticalCommandDialog'
import { criticalReason, isCriticalCommand } from '@/lib/critical-commands'
import { newRequestId } from '@/lib/request-id'
import TerminalAuthDialog from '@/components/TerminalAuthDialog'
import SystemUpdateDialog from '@/components/SystemUpdateDialog'
// Dynamically import Terminal to avoid SSR issues with xterm
const Terminal = dynamic(() => import('@/components/Terminal'), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-full">Loading terminal...</div>
})

const MachineAnalytics = dynamic(() => import('@/components/charts/MachineAnalytics'), {
  ssr: false,
  loading: () => <div className="min-h-[640px] rounded-xl border border-slate-800 bg-[#0d141b] shadow-sm animate-pulse" />
})

interface Machine {
  id: string
  hostname: string
  ip: string
  osInfo: string | null
  agentVersion?: string | null
  agentArch?: string | null
  status: string
  lastSeen: string
  createdAt: string
  notes: string | null
  metrics: Array<{
    id: string
    cpuUsage: number
    ramUsage: number
    ramTotal: number
    ramUsed: number
    diskUsage: number
    diskTotal: number
    diskUsed: number
    disks?: Array<{ path: string; usage: number; total: number; used: number }> | null
    uptime: number
    timestamp: string
  }>
  commands: Array<{
    id: string
    command: string
    output: string | null
    exitCode: number | null
    status: string
    createdAt: string
    completedAt: string | null
  }>
  ports: Array<{
    id: string
    port: number
    proto: string
    service: string
    state: string
    lastSeen: string
  }>
  links: Array<{
    id: string
    title: string
    url: string
    description: string | null
    createdAt: string
    updatedAt: string
  }>
}

/** A reboot is over when the machine registers again, not at the next heartbeat. */
const REBOOT_LIMIT_MS = 5 * 60_000

interface RunningCommand {
  command: string
  commandId: string
  kind: 'command' | 'agentUpdate'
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

export default function MachinePage() {
  const params = useParams()
  const router = useRouter()
  const t = useTranslations('machine')
  const tRemote = useTranslations('remote')
  const locale = useLocale()
  const dateLocale = locale === 'de' ? de : enUS
  const [machine, setMachine] = useState<Machine | null>(null)
  const [loading, setLoading] = useState(true)
  const { socket } = useRealtime()
  const [showTerminal, setShowTerminal] = useState(false)
  const [pendingTerminalAuth, setPendingTerminalAuth] = useState(false)
  const [executing, setExecuting] = useState<RunningCommand | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const executingRef = useRef<string | null>(null)
  const [commandLogDialog, setCommandLogDialog] = useState<RunningCommand | null>(null)
  const [reboot, setReboot] = useState<{ commandId: string; overdue: boolean } | null>(null)
  const rebooting = reboot !== null
  const rebootId = reboot?.commandId
  const [pendingCriticalCommand, setPendingCriticalCommand] = useState<string | null>(null)
  const [securitySummary, setSecuritySummary] = useState<{
    openEvents: number
    highestSeverity: string | null
    securityUpdates: number
    availableUpdates: number
    lastScanAt: string | null
    vulnerabilities: SecuritySummary['vulnerabilities']
    securityStatus: SecuritySummary['securityStatus']
  }>({ openEvents: 0, highestSeverity: null, securityUpdates: 0, availableUpdates: 0, lastScanAt: null, vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0, unknown: 0, total: 0, unfixed: 0 }, securityStatus: 'unknown' })
  const [notesDraft, setNotesDraft] = useState('')
  const [notesDirty, setNotesDirty] = useState(false)
  const [notesSaving, setNotesSaving] = useState(false)
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null)
  const [linkForm, setLinkForm] = useState({
    title: '',
    url: '',
    description: ''
  })
  const [linkSaving, setLinkSaving] = useState(false)
  const [linkRemoving, setLinkRemoving] = useState<string | null>(null)
  const [docsExpanded, setDocsExpanded] = useState(false)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [latestAgentVersion, setLatestAgentVersion] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/agent-manifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setLatestAgentVersion(d?.version ?? null))
      .catch(() => {})
  }, [])
  const [showUpdateDialog, setShowUpdateDialog] = useState(false)
  
  useEffect(() => {
    if (!rebootId) return
    const timer = setTimeout(() => {
      setReboot((current) => current && { ...current, overdue: true })
    }, REBOOT_LIMIT_MS)
    return () => clearTimeout(timer)
  }, [rebootId])

  useEffect(() => {
    if (!machine || notesDirty) return
    setNotesDraft(machine.notes || '')
  }, [machine, notesDirty])

  useEffect(() => {
    fetchMachine()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  useRealtimeMessages((data) => {
    // Only the own command ends the own display
    if (data.type === 'command_completed' || (data.type === 'error' && data.requestType !== 'cancel_command')) {
      if (!data.commandId) return
      const failed = data.type === 'error' || data.exitCode !== 0
      setReboot((r) => (r?.commandId === data.commandId && failed ? null : r))
      if (executingRef.current === data.commandId) {
        executingRef.current = null
        setExecuting(null)
        void fetchMachine()
      }
      return
    }

    if (data.machineId !== params.id) return

    if (data.type === 'machine_status_changed') {
      setMachine((prev) => prev ? { ...prev, status: data.status } : null)
      if (data.status === 'online') {
        setReboot(null)
        void fetchMachine()
      }
    } else if (data.type === 'vulnerabilities_updated') {
      void fetchSecuritySummary()
    } else if (data.type === 'machine_heartbeat') {
      setMachine((prev) => prev && { ...prev, status: 'online', lastSeen: data.timestamp || new Date().toISOString() })
    } else if (data.type === 'machine_metrics') {
      setMachine((prev) => prev && {
        ...prev,
        metrics: [data.metrics],
      })
    }
  }, () => void fetchMachine())

  const fetchSecuritySummary = async () => {
    try {
      const res = await fetch(`/api/vms/${params.id}/security/summary`, { cache: 'no-store' })
      if (!res.ok) return
      const summary: SecuritySummary = await res.json()
      setSecuritySummary({
        openEvents: summary.openEvents,
        highestSeverity: summary.highestSeverity,
        securityUpdates: summary.lastScan?.securityUpdates ?? 0,
        availableUpdates: summary.lastScan?.updates ?? 0,
        lastScanAt: summary.lastScan?.createdAt ?? null,
        vulnerabilities: summary.vulnerabilities,
        securityStatus: summary.securityStatus
      })
    } catch (error) {
      console.error('Failed to fetch security summary:', error)
    }
  }

  const fetchMachine = async () => {
    try {
      const summaryRequest = fetchSecuritySummary()
      const sessionRequest = fetch('/api/auth/session-time').catch(() => null)
      const res = await fetch(`/api/machines/${params.id}`)
      
      // Check if unauthorized (expired cookie)
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      
      if (!res.ok) {
        router.push('/')
        return
      }
      const data = await res.json()
      setMachine(data.machine)
      setLoading(false)
      
      const [, sessionRes] = await Promise.all([summaryRequest, sessionRequest])
      
      if (sessionRes?.ok) {
        try {
          const sessionData = await sessionRes.json()
          if (sessionData.role) setUserRole(sessionData.role)
        } catch (_) {}
      }
    } catch (error) {
      console.error('Failed to fetch machine:', error)
      router.push('/')
    } finally {
      setLoading(false)
    }
  }

  // Prüft ob ein Befehl kritisch ist und führt ihn entsprechend aus
  const handleCommand = (command: string) => {
    if (isCriticalCommand(command)) {
      // Kritischer Befehl - zeige Passwort-Dialog
      setPendingCriticalCommand(command)
    } else {
      // Normaler Befehl - direkt ausführen
      executeCommand(command)
    }
  }

  const showRun = (run: RunningCommand) => {
    executingRef.current = run.commandId
    setExecuting(run)
    setCommandLogDialog(run)
  }

  const executeCommand = (command: string) => {
    if (!machine) return
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      alert(tRemote('terminal.serverGone'))
      return
    }
    const run: RunningCommand = { command, commandId: newRequestId('cmd'), kind: 'command' }
    showRun(run)
    if (criticalReason(command) === 'power') setReboot({ commandId: run.commandId, overdue: false })
    socket.send(JSON.stringify({ type: 'execute_command', machineId: machine.id, command, commandId: run.commandId }))
  }

  const updateAgent = () => {
    if (!machine) return
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      alert(tRemote('terminal.serverGone'))
      return
    }
    // The server picks version, checksum and download location from its agent
    // manifest and signs the request; the browser only names the machine.
    const run: RunningCommand = { command: 'Agent Update', commandId: newRequestId('upd'), kind: 'agentUpdate' }
    showRun(run)
    socket.send(JSON.stringify({ type: 'update_agent', machineId: machine.id, commandId: run.commandId }))
  }

  const deleteMachine = async () => {
    if (!machine) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/machines/${machine.id}/delete`, {
        method: 'DELETE',
      })
      if (res.ok) {
        router.push('/')
      } else {
        alert(t('errors.deleteMachine'))
      }
    } catch (error) {
      console.error('Failed to delete machine:', error)
      alert(t('errors.deleteMachine'))
    } finally {
      setDeleting(false)
    }
  }

  const saveNotes = async () => {
    if (!machine || notesSaving) return

    try {
      setNotesSaving(true)
      const res = await fetch(`/api/machines/${machine.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ notes: notesDraft })
      })

      if (!res.ok) {
        throw new Error('Failed to save notes')
      }

      const data = await res.json()
      setMachine((prev) => prev ? { ...prev, notes: data.notes } : prev)
      setNotesDirty(false)
      setNotesSavedAt(new Date().toISOString())
    } catch (error) {
      console.error('Failed to save notes:', error)
      alert(t('errors.saveNotes'))
    } finally {
      setNotesSaving(false)
    }
  }

  const addLink = async (event: FormEvent) => {
    event.preventDefault()
    if (!machine || linkSaving) return

    if (!linkForm.title.trim() || !linkForm.url.trim()) {
      alert(t('errors.linkValidation'))
      return
    }

    try {
      setLinkSaving(true)
      const res = await fetch(`/api/machines/${machine.id}/links`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(linkForm)
      })

      if (!res.ok) {
        throw new Error('Failed to add link')
      }

      const data = await res.json()
      setMachine((prev) => prev ? { ...prev, links: [data.link, ...(prev.links || [])] } : prev)
      setLinkForm({ title: '', url: '', description: '' })
    } catch (error) {
      console.error('Failed to add link:', error)
      alert(t('errors.addLink'))
    } finally {
      setLinkSaving(false)
    }
  }

  const removeLink = async (linkId: string) => {
    if (!machine) return

    try {
      setLinkRemoving(linkId)
      const res = await fetch(`/api/machines/${machine.id}/links`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ linkId })
      })

      if (!res.ok) {
        throw new Error('Failed to delete link')
      }

      setMachine((prev) => prev ? {
        ...prev,
        links: prev.links?.filter((link) => link.id !== linkId) || []
      } : prev)
    } catch (error) {
      console.error('Failed to delete link:', error)
      alert(t('errors.deleteLink'))
    } finally {
      setLinkRemoving(null)
    }
  }

  if (loading) {
    return (
      <>
        <div className="flex items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-4">
            <div className="h-14 w-14 rounded-xl border border-cyan-500/50 bg-cyan-500/10 flex items-center justify-center shadow-[0_0_30px_rgba(0,243,255,0.35)]">
              <div className="h-10 w-10 rounded-full border border-cyan-400/60 animate-spin border-t-transparent" />
            </div>
            <p className="text-sm font-mono tracking-[0.24em] uppercase text-cyan-200/80">
              {t('loading.sync')}
            </p>
          </div>
        </div>
      </>
    )
  }

  if (!machine) {
    return null
  }

  const isOnline = machine.status === 'online'
  const isViewer = userRole === 'viewer'
  const latestMetric = machine.metrics?.[0]
  const lastSeenDate = new Date(machine.lastSeen)
  const lastSeenDisplay = Date.now() - lastSeenDate.getTime() <= 60_000
    ? t('status.live')
    : formatDistanceToNow(lastSeenDate, { addSuffix: true, locale: dateLocale })

  let osInfo: any = {}
  if (machine.osInfo) {
    try {
      osInfo = JSON.parse(machine.osInfo)
    } catch (_error) {
      osInfo = {}
    }
  }

  return (
    <>
      {/* Rebooting Overlay */}
      {rebooting && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 flex items-center justify-center px-4">
          <div className="relative max-w-md w-full rounded-xl border border-slate-800 bg-[#0d141b] p-8 space-y-4 shadow-lg">
            <div className="relative flex flex-col items-center gap-4">
              <RefreshCw className="h-12 w-12 text-cyan-300 animate-spin" />
              <div className="text-center space-y-2">
                <h3 className="text-lg font-semibold text-white">{t('rebooting.title')}</h3>
                <p className="text-sm text-slate-300">
                  {reboot.overdue ? t('rebooting.overdue') : isOnline ? t('rebooting.goingDown') : t('rebooting.subtitle')}
                </p>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                <div className="h-full bg-cyan-500/70 animate-[pulse_2s_ease-in-out_infinite]" />
              </div>
              <button
                onClick={() => setReboot(null)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-200 hover:bg-slate-800 transition-colors"
              >
                {t('rebooting.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-8">
        {/* Header */}
        <header className={cn(
          "flex flex-col gap-6",
          rebooting && "opacity-50 pointer-events-none"
        )}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push('/')}
                className="h-12 w-12 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-all flex items-center justify-center"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="h-12 w-12 rounded-lg border border-cyan-400/30 bg-[#0f161d] flex items-center justify-center">
                {parseIsWindows(machine.osInfo) ? (
                  // Windows Logo
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" className="h-6 w-6 text-cyan-200" fill="currentColor">
                    <path d="m0,12.402,35.687-4.8602,0.0156,34.423-35.67,0.20313zm35.67,33.529,0.0277,34.453-35.67-4.9041-0.002-29.78zm4.3261-39.025,47.318-6.906,0,41.527-47.318,0.37565zm47.329,39.349-0.0111,41.34-47.318-6.6784-0.0663-34.739z"/>
                  </svg>
                ) : (
                  // Linux Logo (Simple Terminal/Console Icon)
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6 text-cyan-200" fill="currentColor">
                    <path d="M20 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4V8h16v10zM7 10h2v2H7zm0 3h2v2H7zm3-3h8v2h-8zm0 3h8v2h-8z"/>
                  </svg>
                )}
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-200/80 font-mono">{t('header.eyebrow')}</p>
                <h1 className="text-2xl font-semibold text-white">{machine.hostname}</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Vulnerability Severity Badges */}
              {securitySummary.vulnerabilities.critical > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-rose-500 bg-rose-500/20 text-rose-200 text-xs font-semibold transition-colors hover:opacity-80"
                  title={t('header.securityLink')}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{securitySummary.vulnerabilities.critical} {t('security.severity.critical')}</span>
                </a>
              )}
              {securitySummary.vulnerabilities.high > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-orange-500 bg-orange-500/20 text-orange-200 text-xs font-semibold transition-colors hover:opacity-80"
                  title={t('header.securityLink')}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{securitySummary.vulnerabilities.high} {t('security.severity.high')}</span>
                </a>
              )}
              {securitySummary.vulnerabilities.medium > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500 bg-amber-500/20 text-amber-200 text-xs font-semibold transition-colors hover:opacity-80"
                  title={t('header.securityLink')}
                >
                  <span>{securitySummary.vulnerabilities.medium} {t('security.severity.medium')}</span>
                </a>
              )}
              {securitySummary.vulnerabilities.unknown > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-600 bg-slate-700/30 text-slate-300 text-xs font-semibold transition-colors hover:opacity-80"
                  title={t('header.securityLink')}
                >
                  <span>{securitySummary.vulnerabilities.unknown} {t('security.severity.unknown')}</span>
                </a>
              )}
              {/* Security Events Badge */}
              {securitySummary.openEvents > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className={cn(
                    "inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold transition-colors hover:opacity-80",
                    securitySummary.highestSeverity === 'critical'
                      ? "border-rose-500 bg-rose-500/20 text-rose-200"
                      : securitySummary.highestSeverity === 'high'
                        ? "border-orange-500 bg-orange-500/20 text-orange-200"
                        : securitySummary.highestSeverity === 'medium'
                          ? "border-amber-500 bg-amber-500/20 text-amber-200"
                          : "border-yellow-500 bg-yellow-500/20 text-yellow-200"
                  )}
                  title={t('header.securityLink')}
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>{t('header.securityBadge', { count: securitySummary.openEvents })}</span>
                </a>
              )}
              {/* Security Updates Badge */}
              {securitySummary.securityUpdates > 0 && (
                <a
                  href={`/security/${machine.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-500/60 bg-cyan-500/10 text-cyan-200 text-xs font-semibold transition-colors hover:opacity-80"
                  title={t('header.securityLink')}
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  <span>{securitySummary.securityUpdates} Updates</span>
                </a>
              )}
              <span className={cn(
                "inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-mono uppercase tracking-[0.18em]",
                isOnline
                  ? "border-emerald-400/40 text-emerald-100 bg-emerald-500/10"
                  : "border-amber-400/40 text-amber-100 bg-amber-500/10"
              )}>
                {isOnline ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                {isOnline ? t('status.online') : t('status.offline')}
              </span>
              {!isViewer && (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-500/40 text-red-100 hover:bg-red-500/10 transition-colors"
                  title={t('actions.delete.title')}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t('actions.delete.label')}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className={cn(
          "space-y-8",
          rebooting && "opacity-50 pointer-events-none"
        )}>
          <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 xl:gap-8">
            {/* System Info */}
            <div className="lg:col-span-2 xl:col-span-3 relative rounded-xl border border-slate-800 bg-[#0d141b] p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 -960 960 960" width="20px" fill="currentColor" className="h-5 w-5 text-cyan-300">
                  <path d="M440-183v-274L200-596v274l240 139Zm80 0 240-139v-274L520-457v274Zm-40-343 237-137-237-137-237 137 237 137ZM160-252q-19-11-29.5-29T120-321v-318q0-22 10.5-40t29.5-29l280-161q19-11 40-11t40 11l280 161q19 11 29.5 29t10.5 40v318q0 22-10.5 40T800-252L520-91q-19 11-40 11t-40-11L160-252Zm320-228Z"/>
                </svg>
                {t('system.title')}
              </h2>
              <div className={cn(
                "grid gap-6",
                machine.links?.length ? "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px]" : "grid-cols-1"
              )}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  {osInfo.distro && (
                    <InfoItem label={t('system.os')} value={`${osInfo.distro} ${osInfo.release}`} />
                  )}
                  {osInfo.kernel && (
                    <InfoItem label={t('system.kernel')} value={osInfo.kernel} />
                  )}
                  <InfoItem label={t('system.hostname')} value={machine.hostname} />
                  <InfoItem label={t('system.ip')} value={machine.ip} />
                </div>

                {machine.links?.length > 0 && (
                  <div>
                    <div className="space-y-2 max-h-[220px] overflow-auto pr-1">
                      {machine.links.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full rounded-lg border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-100 px-3 py-2 transition-colors flex items-center justify-between gap-3"
                          title={link.description || link.url}
                        >
                          <span className="text-sm font-medium truncate">{link.title}</span>
                          <ExternalLink className="h-4 w-4 shrink-0 text-cyan-200/80" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Status Info */}
            <div className="relative rounded-xl border border-slate-800 bg-[#0d141b] p-6 shadow-sm">
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-white mb-2">{t('status.title')}</h2>
              <StatusRow label={t('status.lastSeen')} value={lastSeenDisplay} />
              <StatusRow
                label={t('status.agentVersion')}
                value={
                  !machine.agentVersion
                    ? t('status.agentVersionUnknown')
                    : latestAgentVersion && machine.agentVersion !== latestAgentVersion
                      ? t('status.agentOutdated', { version: machine.agentVersion, latest: latestAgentVersion })
                      : machine.agentVersion
                }
              />
              <StatusRow label={t('status.added')} value={formatDistanceToNow(new Date(machine.createdAt), { addSuffix: true, locale: dateLocale })} />
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-400">{t('status.connection')}</span>
                <div className="flex items-center space-x-2">
                  <div className={cn(
                      "h-2.5 w-2.5 rounded-full",
                      isOnline ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
                    )} />
                    <span className="text-sm font-medium text-white">
                      {isOnline ? t('status.connected') : t('status.disconnected')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Metrics */}
            {latestMetric && (
              <div className="lg:col-span-2 xl:col-span-3 relative rounded-xl border border-slate-800 bg-[#0d141b] p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <Activity className="h-5 w-5 text-emerald-300" />
                  {t('metrics.title')}
                </h2>
                <div className="space-y-6">
                  <MetricBar
                    icon={<Cpu className="h-5 w-5 text-cyan-300" />}
                    label={t('metrics.cpu')}
                    value={latestMetric.cpuUsage}
                    color="from-cyan-400 to-cyan-600"
                  />
                  <MetricBar
                    icon={<MemoryStick className="h-5 w-5 text-purple-300" />}
                    label={t('metrics.ram')}
                    value={latestMetric.ramUsage}
                    color="from-purple-400 to-fuchsia-600"
                    subtitle={`${formatBytes(latestMetric.ramUsed * 1024 * 1024 * 1024)} / ${formatBytes(latestMetric.ramTotal * 1024 * 1024 * 1024)}`}
                  />
                  
                  {/* Disk metrics - show aggregate or per-disk */}
                  {latestMetric.disks && latestMetric.disks.length > 0 ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <HardDrive className="h-5 w-5 text-amber-300" />
                          <span className="text-sm font-medium text-white">{t('metrics.disk')}</span>
                        </div>
                        <span className="text-xs text-slate-400">
                          {latestMetric.disks.length} {latestMetric.disks.length === 1 ? 'drive' : 'drives'}
                        </span>
                      </div>
                      {latestMetric.disks.map((disk, idx) => (
                        <div key={idx} className="pl-7">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs text-slate-400 font-mono">{disk.path}</span>
                            <span className="text-xs text-slate-300">
                              {formatBytes(disk.used * 1024 * 1024 * 1024)} / {formatBytes(disk.total * 1024 * 1024 * 1024)}
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-600 transition-all duration-500"
                              style={{ width: `${Math.min(disk.usage, 100)}%` }}
                            />
                          </div>
                          <div className="flex justify-between mt-0.5">
                            <span className="text-xs text-slate-500">{disk.usage.toFixed(1)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <MetricBar
                      icon={<HardDrive className="h-5 w-5 text-amber-300" />}
                      label={t('metrics.disk')}
                      value={latestMetric.diskUsage}
                      color="from-amber-400 to-orange-600"
                      subtitle={`${formatBytes(latestMetric.diskUsed * 1024 * 1024 * 1024)} / ${formatBytes(latestMetric.diskTotal * 1024 * 1024 * 1024)}`}
                    />
                  )}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                    <div className="flex items-center space-x-2 text-slate-300">
                      <Clock className="h-5 w-5 text-slate-400" />
                      <span className="text-sm">{t('metrics.uptime')}</span>
                    </div>
                    <span className="text-lg font-semibold text-white">
                      {formatUptime(latestMetric.uptime)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Actions */}
            <div className="relative rounded-xl border border-slate-800 bg-[#0d141b] p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <TerminalIcon className="h-5 w-5 text-cyan-300" />
                {t('actions.title')}
              </h2>
              <div className="space-y-3">
                {!isViewer && (
                  <>
                    <ActionButton
                      onClick={() => setPendingTerminalAuth(true)}
                      disabled={!isOnline || rebooting}
                      tone="primary"
                      icon={<TerminalIcon className="h-5 w-5" />}
                      label={t('actions.openTerminal')}
                    />
                    {!parseIsWindows(machine.osInfo) && (
                      <ActionButton
                        onClick={() => setShowUpdateDialog(true)}
                        disabled={!isOnline || rebooting}
                        tone="success"
                        icon={<Download className="h-5 w-5" />}
                        label={t('actions.systemUpdate')}
                        badge={securitySummary.availableUpdates + securitySummary.securityUpdates || undefined}
                      />
                    )}
                    {userRole === 'admin' && (
                      <ActionButton
                        onClick={updateAgent}
                        disabled={
                          !isOnline || !!executing || rebooting || !machine.agentVersion ||
                          !latestAgentVersion || machine.agentVersion === latestAgentVersion
                        }
                        tone="purple"
                        icon={<PackageCheck className="h-5 w-5" />}
                        label={t('actions.agentUpdate')}
                      />
                    )}
                    <ActionButton
                      onClick={() => handleCommand('reboot')}
                      disabled={!isOnline || !!executing || rebooting}
                      tone="warning"
                      icon={<Power className="h-5 w-5" />}
                      label={t('actions.reboot')}
                    />
                  </>
                )}
                <ActionButton
                  onClick={fetchMachine}
                  disabled={rebooting}
                  tone="neutral"
                  icon={<RefreshCw className="h-5 w-5" />}
                  label={t('actions.refresh')}
                />
              </div>

              {executing && !rebooting && (
                <div className="mt-4 p-3 rounded-lg border border-amber-400/40 bg-amber-600/10 text-amber-100">
                  <div className="flex items-center space-x-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-amber-300"></div>
                    <span className="text-sm">{t('actions.executing', { command: executing.command })}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <MachineAnalytics machineId={machine.id} />

          {/* Documentation & Notes - Full Width Below */}
          <div className="relative rounded-xl border border-slate-800 bg-[#0d141b] shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setDocsExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between p-6 text-left hover:bg-slate-800/30 transition-colors"
            >
              <div className="flex items-center gap-3">
                <BookOpen className="h-5 w-5 text-cyan-300" />
                <div>
                  <h2 className="text-lg font-semibold text-white">{t('notesPanel.title')}</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    {t('notesPanel.summary', { notes: machine.notes ? 1 : 0, links: machine.links?.length || 0 })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {notesDirty && (
                  <span className="text-xs px-2 py-1 rounded-full border bg-amber-900/30 text-amber-200 border-amber-700/50">
                    {t('notesPanel.unsaved')}
                  </span>
                )}
                <ChevronDown className={cn(
                  "h-5 w-5 text-slate-400 transition-transform",
                  docsExpanded && "rotate-180"
                )} />
              </div>
            </button>

            {docsExpanded && (
              <div className="border-t border-slate-800">
                {/* Notizen Section */}
                <div className="p-6 space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-white uppercase tracking-wider">{t('notesPanel.notesTitle')}</h3>
                      {notesSavedAt && !notesDirty && (
                        <span className="text-xs text-slate-500">
                          {t('notes.saved', { time: formatDistanceToNow(new Date(notesSavedAt), { addSuffix: true, locale: dateLocale }) })}
                        </span>
                      )}
                    </div>
                    <textarea
                      value={notesDraft}
                      onChange={(e) => {
                        setNotesDraft(e.target.value)
                        setNotesDirty(true)
                      }}
                      rows={8}
                      className="w-full rounded-lg border border-slate-800 bg-[#0f161d] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 resize-none"
                      placeholder={t('notesPanel.placeholder')}
                      disabled={notesSaving || isViewer}
                    />
                    {!isViewer && (
                      <div className="flex justify-end mt-3">
                        <button
                          onClick={saveNotes}
                          disabled={notesSaving || (!notesDirty && (machine.notes || '') === notesDraft)}
                          className={cn(
                            "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                            notesSaving || (!notesDirty && (machine.notes || '') === notesDraft)
                              ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                              : "bg-cyan-600 text-white hover:bg-cyan-500"
                          )}
                        >
                          <Save className="h-4 w-4" />
                          <span>{notesSaving ? t('notesPanel.saving') : t('notesPanel.save')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Links Section */}
                <div className="border-t border-slate-800 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white uppercase tracking-wider">{t('notesPanel.links.title')}</h3>
                    {machine.links?.length ? (
                      <span className="text-xs px-2 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        {t('notesPanel.links.count', { count: machine.links.length })}
                      </span>
                    ) : null}
                  </div>

                  {/* Link Form */}
                  {!isViewer && <form onSubmit={addLink} className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-[2fr_3fr_2fr_auto] gap-3">
                      <input
                        type="text"
                        value={linkForm.title}
                        onChange={(e) => setLinkForm((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full rounded-lg border border-slate-800 bg-[#0f161d] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400"
                        placeholder={t('notesPanel.links.titlePlaceholder')}
                        disabled={linkSaving}
                      />
                      <input
                        type="url"
                        value={linkForm.url}
                        onChange={(e) => setLinkForm((prev) => ({ ...prev, url: e.target.value }))}
                        className="w-full rounded-lg border border-slate-800 bg-[#0f161d] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400"
                        placeholder={t('notesPanel.links.urlPlaceholder')}
                        disabled={linkSaving}
                      />
                      <input
                        type="text"
                        value={linkForm.description}
                        onChange={(e) => setLinkForm((prev) => ({ ...prev, description: e.target.value }))}
                        className="w-full rounded-lg border border-slate-800 bg-[#0f161d] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400"
                        placeholder={t('notesPanel.links.descriptionPlaceholder')}
                        disabled={linkSaving}
                      />
                      <button
                        type="submit"
                        disabled={linkSaving}
                        className={cn(
                          "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                          linkSaving
                            ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                            : "bg-cyan-600 text-white hover:bg-cyan-500"
                        )}
                      >
                        {linkSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                        <span>{linkSaving ? t('notesPanel.links.saving') : t('notesPanel.links.add')}</span>
                      </button>
                    </div>
                  </form>}

                  {/* Links List */}
                  <div className="space-y-2">
                    {(!machine.links || machine.links.length === 0) && (
                      <p className="text-sm text-slate-500 text-center py-4">
                        {t('notesPanel.links.empty')}
                      </p>
                    )}
                    {machine.links?.map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0f161d] p-3 hover:border-cyan-400/40 transition-colors group"
                      >
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            <ExternalLink className="h-4 w-4 text-cyan-300 flex-shrink-0" />
                            <span className="text-sm font-medium text-white group-hover:text-cyan-200 truncate">
                              {link.title}
                            </span>
                          </div>
                          {link.description && (
                            <p className="text-xs text-slate-400 mt-1 truncate">{link.description}</p>
                          )}
                        </a>
                        {!isViewer && (
                          <button
                            onClick={() => removeLink(link.id)}
                            disabled={linkRemoving === link.id}
                            className="ml-3 text-slate-500 hover:text-red-400 p-1 rounded-md hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                            title={t('notesPanel.links.remove')}
                          >
                            {linkRemoving === link.id ? (
                              <RefreshCw className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Security Section Link */}
          {(() => {
            const hasAnyIssue = securitySummary.openEvents > 0 || securitySummary.vulnerabilities.total > 0 || securitySummary.securityUpdates > 0
            const isCritical = securitySummary.highestSeverity === 'critical' || securitySummary.highestSeverity === 'high' || securitySummary.vulnerabilities.critical > 0 || securitySummary.vulnerabilities.high > 0
            // Without findings, green still needs every check to have looked
            const notFullyChecked = !hasAnyIssue && securitySummary.securityStatus !== 'good'
            return (
              <Link
                href={`/security/${machine.id}`}
                className={cn(
                  "block relative rounded-xl border bg-[#0d141b] shadow-sm overflow-hidden hover:border-cyan-500/40 transition-colors group",
                  hasAnyIssue
                    ? isCritical
                      ? "border-rose-500/50 ring-1 ring-rose-500/20"
                      : "border-amber-500/50 ring-1 ring-amber-500/20"
                    : "border-slate-800"
                )}
              >
                <div className="flex items-center justify-between p-6">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "h-10 w-10 rounded-lg flex items-center justify-center",
                      hasAnyIssue
                        ? isCritical
                          ? "bg-rose-500/20 border border-rose-500/40"
                          : "bg-amber-500/20 border border-amber-500/40"
                        : notFullyChecked
                          ? "bg-slate-800/60 border border-slate-600"
                          : "bg-emerald-500/20 border border-emerald-500/40"
                    )}>
                      <ShieldAlert className={cn(
                        "h-5 w-5",
                        hasAnyIssue
                          ? isCritical ? "text-rose-300" : "text-amber-300"
                          : notFullyChecked ? "text-slate-300" : "text-emerald-300"
                      )} />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-white group-hover:text-cyan-100 transition-colors">{t('security.title')}</h2>
                      <p className="text-sm text-slate-400 mt-1">
                        {hasAnyIssue
                          ? securitySummary.openEvents > 0
                            ? t('security.open', { count: securitySummary.openEvents, severity: t(`security.severity.${securitySummary.highestSeverity || 'info'}`) })
                            : t('security.vulnerabilitiesFound')
                          : notFullyChecked ? t('security.notFullyChecked') : t('security.safe')
                        }
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ExternalLink className="h-5 w-5 text-slate-400 group-hover:text-cyan-400 transition-colors" />
                  </div>
                </div>
                {/* Detailed Security Badges */}
                {hasAnyIssue && (
                  <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
                    {securitySummary.vulnerabilities.critical > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-rose-500 bg-rose-500/20 text-rose-200 text-[11px] font-semibold">
                        <ShieldAlert className="h-3 w-3" />
                        {securitySummary.vulnerabilities.critical} {t('security.severity.critical')}
                      </span>
                    )}
                    {securitySummary.vulnerabilities.high > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-orange-500 bg-orange-500/20 text-orange-200 text-[11px] font-semibold">
                        <ShieldAlert className="h-3 w-3" />
                        {securitySummary.vulnerabilities.high} {t('security.severity.high')}
                      </span>
                    )}
                    {securitySummary.vulnerabilities.medium > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-500 bg-amber-500/20 text-amber-200 text-[11px] font-semibold">
                        {securitySummary.vulnerabilities.medium} {t('security.severity.medium')}
                      </span>
                    )}
                    {securitySummary.vulnerabilities.unknown > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-600 bg-slate-700/30 text-slate-300 text-[11px] font-semibold">
                        {securitySummary.vulnerabilities.unknown} {t('security.severity.unknown')}
                      </span>
                    )}
                    {securitySummary.openEvents > 0 && (
                      <span className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold",
                        securitySummary.highestSeverity === 'critical'
                          ? "border-rose-500 bg-rose-500/20 text-rose-200"
                          : securitySummary.highestSeverity === 'high'
                            ? "border-orange-500 bg-orange-500/20 text-orange-200"
                            : "border-amber-500 bg-amber-500/20 text-amber-200"
                      )}>
                        <ShieldAlert className="h-3 w-3" />
                        {t('header.securityBadge', { count: securitySummary.openEvents })}
                      </span>
                    )}
                    {securitySummary.securityUpdates > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-cyan-500/60 bg-cyan-500/10 text-cyan-200 text-[11px] font-semibold">
                        <PackageCheck className="h-3 w-3" />
                        {securitySummary.securityUpdates} Updates
                      </span>
                    )}
                  </div>
                )}
              </Link>
            )
          })()}
        </main>

        {/* Terminal Modal */}
        {showTerminal && (
          <Terminal
            machineId={machine.id}
            socket={socket}
            onClose={() => setShowTerminal(false)}
            onAuthRequired={() => {
              setShowTerminal(false)
              setPendingTerminalAuth(true)
            }}
          />
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="relative max-w-md w-full rounded-xl border border-slate-800 bg-[#0d141b] shadow-lg p-6">
              <div className="flex items-start space-x-4">
                <div className="flex-shrink-0">
                  <div className="bg-red-500/15 border border-red-400/40 rounded-full p-3">
                    <Trash2 className="h-6 w-6 text-red-200" />
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-white mb-2">
                    {t('deleteModal.title')}
                  </h3>
                  <p className="text-sm text-slate-300 mb-4">
                    {t('deleteModal.description', { hostname: machine.hostname })}
                  </p>
                  <div className="flex space-x-3">
                    <button
                      onClick={() => setShowDeleteConfirm(false)}
                      disabled={deleting}
                      className="flex-1 px-4 py-2 rounded-lg border border-white/20 text-slate-200 hover:bg-white/5 transition-colors disabled:opacity-60"
                    >
                      {t('deleteModal.cancel')}
                    </button>
                    <button
                      onClick={() => {
                        setShowDeleteConfirm(false)
                        deleteMachine()
                      }}
                      disabled={deleting}
                      className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center justify-center space-x-2 shadow-[0_0_20px_rgba(255,0,85,0.25)]"
                    >
                      {deleting ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          <span>{t('deleteModal.deleting')}</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="h-4 w-4" />
                          <span>{t('deleteModal.confirm')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Command Log Dialog */}
        {commandLogDialog && (
          <CommandLogDialog
            command={commandLogDialog.command}
            commandId={commandLogDialog.commandId}
            kind={commandLogDialog.kind}
            machineId={machine.id}
            socket={socket}
            onClose={() => setCommandLogDialog(null)}
          />
        )}

        {/* Critical Command Password Dialog */}
        {pendingCriticalCommand && (
          <CriticalCommandDialog
            command={pendingCriticalCommand}
            onConfirm={() => {
              const cmd = pendingCriticalCommand
              setPendingCriticalCommand(null)
              executeCommand(cmd)
            }}
            onCancel={() => setPendingCriticalCommand(null)}
          />
        )}
      </div>


      {/* Terminal Authentication Dialog */}
      {pendingTerminalAuth && (
        <TerminalAuthDialog
          machineName={machine.hostname}
          onConfirm={() => {
            setPendingTerminalAuth(false)
            setShowTerminal(true)
          }}
          onCancel={() => setPendingTerminalAuth(false)}
        />
      )}

      {/* System Update Dialog */}
      {showUpdateDialog && (
        <SystemUpdateDialog
          machineId={machine.id}
          machineHostname={machine.hostname}
          socket={socket}
          lastScanAt={securitySummary.lastScanAt}
          onClose={() => setShowUpdateDialog(false)}
        />
      )}
    </>
  )
}

function MetricBar({
  icon,
  label,
  value,
  color,
  subtitle,
}: {
  icon: ReactNode
  label: string
  value: number
  color: string
  subtitle?: string
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2 text-slate-300">
          {icon}
          <span className="text-sm font-medium">{label}</span>
        </div>
        <span className="text-lg font-semibold text-white">{value.toFixed(1)}%</span>
      </div>
      <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all duration-500 bg-gradient-to-r", color)}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
      {subtitle && (
        <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
      )}
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-mono">{label}</p>
      <p className="text-sm font-semibold text-white break-all">{value}</p>
    </div>
  )
}

type ActionTone = 'primary' | 'success' | 'purple' | 'warning' | 'neutral'

function ActionButton({
  onClick,
  disabled,
  icon,
  label,
  tone = 'primary',
  badge,
}: {
  onClick: () => void
  disabled?: boolean
  icon: ReactNode
  label: string
  tone?: ActionTone
  badge?: number
}) {
  const toneMap: Record<ActionTone, string> = {
    primary: 'bg-cyan-600 text-white hover:bg-cyan-500 border border-cyan-500/50',
    success: 'bg-emerald-600 text-white hover:bg-emerald-500 border border-emerald-500/50',
    purple: 'bg-purple-600 text-white hover:bg-purple-500 border border-purple-500/50',
    warning: 'bg-amber-600 text-white hover:bg-amber-500 border border-amber-500/50',
    neutral: 'bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700',
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative w-full flex items-center space-x-3 px-4 py-3 rounded-lg font-medium transition-all",
        disabled
          ? "opacity-50 cursor-not-allowed"
          : "",
        toneMap[tone]
      )}
    >
      <div className="flex items-center gap-3 flex-1">
        {icon}
        <span>{label}</span>
      </div>
      {badge != null && badge > 0 && (
        <span className="ml-auto inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-white/20 text-white text-xs font-bold leading-none">
          {badge}
        </span>
      )}
    </button>
  )
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-400">{label}</span>
      <span className="text-sm font-medium text-white">{value}</span>
    </div>
  )
}
