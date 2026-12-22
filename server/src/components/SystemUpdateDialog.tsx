'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations, useLocale } from 'next-intl'
import {
  X,
  Download,
  Search,
  Shield,
  Package,
  Loader2,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  Terminal as TerminalIcon,
  CheckCircle2,
  AlertTriangle,
  Info,
  ScanLine,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { newRequestId } from '@/lib/request-id'
import CommandOutput from '@/components/command/CommandOutput'
import { useCommandResult } from '@/components/command/useCommandResult'

interface VMPackage {
  id: string
  name: string
  version: string
  manager: string | null
  status: string
}

/** What to update; the server looks up the names and builds the command. */
interface UpdateRequest {
  packages: string[] | 'all'
  label: string
}

interface SystemUpdateDialogProps {
  machineId: string
  machineHostname: string
  socket: WebSocket | null
  lastScanAt: string | null
  onClose: () => void
}

const REASONS = new Set([
  'timeout', 'cancelled', 'agent_stopped', 'agent_restarted', 'agent_disconnected',
  'no_response', 'start_failed', 'signature', 'clock', 'format',
])
const ERROR_CODES = new Set([
  'agent_offline', 'agent_too_old', 'machine_key_missing', 'duplicate_command', 'dispatch_failed',
  'step_up_required', 'forbidden', 'not_found', 'no_packages', 'unsupported_packages',
])
const translated = (known: Set<string>, key: string | null, fallback: string) => (key && known.has(key) ? key : fallback)

function StatusPill({ status }: { status: string }) {
  const t = useTranslations('machine.systemUpdateDialog')
  if (status === 'security_update') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-900/60 border border-rose-600/50 text-rose-200">
        <Shield className="h-2.5 w-2.5" />
        {t('statusSecurity')}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-900/60 border border-amber-600/50 text-amber-200">
      <Download className="h-2.5 w-2.5" />
      {t('statusUpdate')}
    </span>
  )
}

function ManagerPill({ manager }: { manager: string | null }) {
  if (!manager) return null
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 border border-slate-700 text-slate-400">
      {manager}
    </span>
  )
}

// ─── Password dialog ────────────────────────────────────────────────────────
function PasswordPrompt({
  onConfirm,
  onCancel,
  label,
}: {
  onConfirm: () => void
  onCancel: () => void
  label: string
}) {
  const t = useTranslations('machine.systemUpdateDialog.auth')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const handle = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [onCancel])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password.trim()) { setError(t('errorEmpty')); return }
    setVerifying(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        onConfirm()
      } else {
        const d = await res.json()
        setError(d.error || t('errorWrong'))
        setPassword('')
        inputRef.current?.focus()
      }
    } catch {
      setError(t('errorConnection'))
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-10 rounded-xl">
      <div className="w-full max-w-sm mx-4 rounded-xl border border-slate-700 bg-[#0d141b] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-emerald-950/50 to-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <Download className="h-4 w-4 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">{t('title')}</h3>
              <p className="text-xs text-slate-400 truncate max-w-[200px]">{label}</p>
            </div>
          </div>
          <button onClick={onCancel} className="text-slate-400 hover:text-white p-1.5 rounded hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock className="h-4 w-4 text-slate-500" />
            </div>
            <input
              ref={inputRef}
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={verifying}
              placeholder={t('passwordPlaceholder')}
              className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-700 bg-slate-900/80 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 disabled:opacity-50"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-300"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {error && (
            <p className="text-xs text-red-300 flex items-center gap-1.5">
              <X className="h-3.5 w-3.5 flex-shrink-0" />
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={verifying}
              className="flex-1 py-2 rounded-lg border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-all disabled:opacity-50"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={verifying || !password.trim()}
              className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {verifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {verifying ? t('confirming') : t('confirm')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Main Dialog ─────────────────────────────────────────────────────────────
export default function SystemUpdateDialog({
  machineId,
  machineHostname,
  socket,
  lastScanAt,
  onClose,
}: SystemUpdateDialogProps) {
  const t = useTranslations('machine.systemUpdateDialog')
  const locale = useLocale()
  const dateLocale = locale === 'de' ? 'de-DE' : 'en-GB'

  const [packages, setPackages] = useState<VMPackage[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [mounted, setMounted] = useState(false)

  const tCommand = useTranslations('remote.command')
  const tError = useTranslations('remote.error')
  const [loadFailed, setLoadFailed] = useState(false)
  const [asking, setAsking] = useState<UpdateRequest | null>(null)
  const [run, setRun] = useState<(UpdateRequest & { commandId: string }) | null>(null)
  const [scanToast, setScanToast] = useState(false)
  const result = useCommandResult(socket, machineId, run?.commandId ?? '')
  const busy = run !== null && (result.state === 'running' || result.state === 'cancelling')
  const isUpdating = (id: string) => busy && run !== null && (run.packages === 'all' || run.packages.includes(id))

  useEffect(() => {
    setMounted(true)
    fetchPackages()
    return () => setMounted(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Close on Escape
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !asking) onClose()
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [onClose, asking])

  const fetchPackages = async () => {
    setLoading(true)
    setLoadFailed(false)
    try {
      const res = await fetch(`/api/vms/${machineId}/packages?all=true&status=security_update,update_available`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const updatable = (data.packages || []).filter(
        (p: VMPackage) => p.status === 'update_available' || p.status === 'security_update'
      )
      // Sort: security_update first, then alphabetically
      updatable.sort((a: VMPackage, b: VMPackage) => {
        if (a.status === b.status) return a.name.localeCompare(b.name)
        return a.status === 'security_update' ? -1 : 1
      })
      setPackages(updatable)
    } catch (e) {
      console.error('Failed to fetch packages:', e)
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }

  // A finished scan replaces the package list
  useEffect(() => {
    if (!socket) return
    const onMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'scan_completed' && data.machineId === machineId) void fetchPackages()
      } catch {
        // not for us
      }
    }
    socket.addEventListener('message', onMessage)
    return () => socket.removeEventListener('message', onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, machineId])

  const triggerScan = useCallback(() => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ type: 'trigger_scan', machineId }))
    setScanToast(true)
    setTimeout(() => setScanToast(false), 8000)
  }, [socket, machineId])

  // Also after a failure: some packages may have been installed
  const ended = run !== null && result.state === 'finished'
  useEffect(() => {
    if (ended) triggerScan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, run?.commandId])

  const startUpdate = (request: UpdateRequest) => {
    setAsking(null)
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      alert(tCommand('disconnected'))
      return
    }
    const commandId = newRequestId('pkg')
    setRun({ ...request, commandId })
    socket.send(JSON.stringify({ type: 'update_packages', machineId, commandId, packages: request.packages }))
  }

  const updateAll = () => setAsking({ packages: 'all', label: t('updateAllLabel', { count: packages.length }) })

  const filteredPackages = packages.filter(pkg =>
    !searchQuery ||
    pkg.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (pkg.manager || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  const securityCount = packages.filter(p => p.status === 'security_update').length
  const updateCount = packages.filter(p => p.status === 'update_available').length

  if (!mounted) return null

  const succeeded = result.state === 'finished' && result.exitCode === 0 && !result.reason
  const statusColor = busy ? 'text-cyan-300' : succeeded ? 'text-emerald-300' : 'text-rose-300'
  const statusText =
    result.errorCode ? tError(translated(ERROR_CODES, result.errorCode, 'unknown'))
    : result.state === 'cancelling' ? tCommand('cancelling')
    : result.state === 'running' ? tCommand('running')
    : succeeded ? tCommand('success')
    : result.reason && REASONS.has(result.reason) ? tCommand(`reason.${result.reason}`)
    : tCommand('failed', { code: result.exitCode ?? '?' })

  const content = (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      style={{ zIndex: 99998 }}
    >
      <div className="relative rounded-xl border border-slate-700/80 bg-[#0d141b] shadow-2xl w-full max-w-[1400px] h-[90vh] flex flex-col overflow-hidden">
        {/* Password overlay */}
        {asking && (
          <PasswordPrompt
            label={asking.label}
            onConfirm={() => startUpdate(asking)}
            onCancel={() => setAsking(null)}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-gradient-to-r from-emerald-950/30 to-slate-900/30 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <Download className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">System Update</h2>
              <p className="text-xs text-slate-400">{machineHostname}</p>
            </div>
            {/* Summary badges */}
            <div className="flex items-center gap-2 ml-2">
              {securityCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-900/50 border border-rose-600/40 text-rose-200 text-xs font-semibold">
                  <Shield className="h-3 w-3" />
                  {securityCount} Security
                </span>
              )}
              {updateCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-900/50 border border-amber-600/40 text-amber-200 text-xs font-semibold">
                  <Package className="h-3 w-3" />
                  {updateCount} Updates
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {packages.length > 0 && (
              <button
                onClick={updateAll}
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-all border border-emerald-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="h-4 w-4" />
                {t('updateAllBtn', { count: packages.length })}
              </button>
            )}
            <button
              onClick={fetchPackages}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title={t('refreshList')}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Split body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* ── Left panel: Package list ──────────────────────────────── */}
          <div className="w-[42%] flex flex-col border-r border-slate-800 min-h-0">
            {/* Search */}
            <div className="px-4 py-3 border-b border-slate-800 flex-shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-700 bg-slate-900/60 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {filteredPackages.length < packages.length
                  ? t('packageCountFiltered', { filtered: filteredPackages.length, total: packages.length })
                  : t('packageCount', { total: packages.length })}
              </p>
            </div>

            {/* Package list */}
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
              {loading ? (
                <div className="flex items-center justify-center h-32 text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  <span className="text-sm">{t('loading')}</span>
                </div>
              ) : loadFailed ? (
                <div className="flex items-center justify-center h-32 gap-2 text-rose-300 text-sm">
                  <AlertTriangle className="h-4 w-4" />
                  {t('loadFailed')}
                </div>
              ) : filteredPackages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 gap-2 text-slate-500">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500/50" />
                  <p className="text-sm">
                    {packages.length === 0 ? t('noUpdates') : t('noResults')}
                  </p>
                </div>
              ) : (
                filteredPackages.map(pkg => (
                  <div
                    key={pkg.id}
                    className={cn(
                      'rounded-lg border p-3 transition-colors',
                      isUpdating(pkg.id)
                        ? 'border-emerald-500/50 bg-emerald-950/20'
                        : 'border-slate-800 bg-[#0c121a]/80 hover:border-slate-700'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-medium text-white truncate">{pkg.name}</p>
                          <StatusPill status={pkg.status} />
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-xs text-slate-500 font-mono">{pkg.version}</span>
                          <ManagerPill manager={pkg.manager} />
                        </div>
                      </div>
                      <button
                        onClick={() => setAsking({ packages: [pkg.id], label: pkg.name })}
                        disabled={busy}
                        className={cn(
                          'flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                          isUpdating(pkg.id)
                            ? 'bg-emerald-800/50 border-emerald-600/50 text-emerald-300 cursor-default'
                            : 'bg-emerald-700/20 border-emerald-600/40 text-emerald-300 hover:bg-emerald-600/30 hover:border-emerald-500/60 disabled:opacity-50 disabled:cursor-not-allowed'
                        )}
                      >
                        {isUpdating(pkg.id) ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        {t('updateBtn')}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Info: data freshness */}
            <div className="px-3 py-2.5 border-t border-slate-800 flex-shrink-0 bg-[#0a1018]/60">
              <div className="flex items-start gap-2">
                <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-slate-600" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-slate-500">
                    {t('infoText')}
                  </p>
                  {lastScanAt && (
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {t('lastScan')}{' '}
                      <span className="font-mono text-slate-500">
                        {new Date(lastScanAt).toLocaleString(dateLocale, {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </p>
                  )}
                </div>
                <button
                  onClick={triggerScan}
                  disabled={!socket || socket.readyState !== WebSocket.OPEN}
                  className="flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-700 bg-slate-800/60 text-slate-300 hover:border-cyan-600/50 hover:bg-cyan-900/20 hover:text-cyan-300 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  title={t('scanNowTitle')}
                >
                  <ScanLine className="h-3 w-3" />
                  {t('scanNowBtn')}
                </button>
              </div>
            </div>
          </div>

          {/* ── Right panel: Output ───────────────────────────────────── */}
          <div className="flex-1 flex flex-col min-h-0 bg-[#0a1018]">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 flex-shrink-0 bg-[#0d141b]">
              <div className="flex items-center gap-2 min-w-0">
                <TerminalIcon className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                <span className="text-sm font-medium text-slate-300 truncate">{run ? run.label : t('outputTitle')}</span>
              </div>
              {run && (
                <div className="flex items-center gap-2 flex-shrink-0" aria-live="polite">
                  <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', statusColor)}>
                    {busy
                      ? <Loader2 className="h-3 w-3 animate-spin" />
                      : succeeded ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {statusText}
                  </span>
                  {result.state === 'running' && (
                    <button
                      onClick={result.cancel}
                      className="px-2.5 py-1 rounded-lg border border-rose-600/50 text-xs text-rose-200 hover:bg-rose-900/30 transition-colors"
                    >
                      {tCommand('cancel')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 relative">
              {run ? (
                <CommandOutput result={result} className="absolute inset-0" />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-slate-600">
                  <div className="h-16 w-16 rounded-2xl bg-slate-800/50 border border-slate-700/50 flex items-center justify-center">
                    <TerminalIcon className="h-8 w-8 text-slate-500" />
                  </div>
                  <div className="text-center px-6">
                    <p className="text-sm text-slate-400 font-medium">{t('placeholderTitle')}</p>
                    <p className="text-xs text-slate-500 mt-1">{t('placeholderHint')}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-2 border-t border-slate-800 flex-shrink-0 bg-[#0d141b]">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <Info className="h-3 w-3" />
                <span>{!run || busy ? t('unattended') : ended ? t('scanAfterUpdate') : ''}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  const toast = scanToast ? createPortal(
    <div
      className={cn(
        'fixed top-5 right-5 z-[99999] flex items-start gap-3 px-4 py-3 rounded-xl border shadow-2xl',
        'bg-[#0d1f17] border-emerald-600/50 text-white',
        'animate-in slide-in-from-top-2 fade-in duration-300',
      )}
      style={{ maxWidth: 340 }}
    >
      <div className="h-8 w-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center flex-shrink-0 mt-0.5">
        <ScanLine className="h-4 w-4 text-emerald-300" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-emerald-100">{t('toastTitle')}</p>
        <p className="text-xs text-slate-400 mt-0.5">
          {t('toastDesc')}
        </p>
        {/* progress bar shrinking over 8s */}
        <div className="mt-2 h-0.5 w-full rounded-full bg-slate-700 overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full origin-left"
            style={{ animation: 'shrink-width 8s linear forwards' }}
          />
        </div>
      </div>
      <button
        onClick={() => setScanToast(false)}
        className="text-slate-500 hover:text-slate-300 transition-colors flex-shrink-0 mt-0.5"
      >
        <X className="h-4 w-4" />
      </button>
      <style>{`
        @keyframes shrink-width {
          from { width: 100%; }
          to   { width: 0%; }
        }
      `}</style>
    </div>,
    document.body
  ) : null

  return (
    <>
      {createPortal(content, document.body)}
      {toast}
    </>
  )
}
