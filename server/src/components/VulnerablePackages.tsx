'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

const CVE_PAGE_SIZE = 50
const LEVELS = ['critical', 'high', 'medium', 'low', 'unknown'] as const

type Level = (typeof LEVELS)[number]

type VulnerablePackage = Record<Level, number> & {
  packageId: string
  name: string
  version: string
  fixedVersion: string
}

type Vulnerability = {
  id: string
  cveId: string
  severity: string
  score: number | null
  description: string | null
  packageName: string
  packageVersion: string
  fixedVersion: string | null
}

const SEVERITY_TONES: Record<string, string> = {
  critical: 'border-rose-500/60 text-rose-200 bg-rose-500/10',
  high: 'border-orange-500/60 text-orange-200 bg-orange-500/10',
  medium: 'border-amber-400/60 text-amber-200 bg-amber-500/10',
  low: 'border-slate-600 text-slate-400 bg-slate-800/60',
  info: 'border-slate-700 text-slate-200 bg-slate-800/60',
  unknown: 'border-slate-700 text-slate-300 bg-slate-800/60'
}

export function SeverityPill({ severity, count }: { severity: string; count?: number }) {
  const t = useTranslations('severity')
  const level = severity?.toLowerCase() in SEVERITY_TONES ? severity.toLowerCase() : 'unknown'
  return (
    <span className={cn('text-[11px] uppercase tracking-[0.2em] px-2 py-1 rounded-full border whitespace-nowrap', SEVERITY_TONES[level])}>
      {count !== undefined && `${count} `}
      {t(level)}
    </span>
  )
}

export function getVulnerabilityLink(cveId: string) {
  if (!cveId) return '#'
  return cveId.toUpperCase().startsWith('CVE-')
    ? `https://nvd.nist.gov/vuln/detail/${cveId}`
    : `https://osv.dev/vulnerability/${cveId}`
}

async function fetchJson(url: string) {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** CVEs of one query, loaded page by page: a kernel alone can have thousands. */
function CveList({ url, version, showPackage }: { url: string; version: number; showPackage?: boolean }) {
  const t = useTranslations('vulnerablePackages')
  const [items, setItems] = useState<Vulnerability[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  // Late responses must not overwrite newer ones
  const requestSeq = useRef(0)

  const load = useCallback(async (cursor?: string) => {
    const seq = ++requestSeq.current
    setLoading(true)
    setFailed(false)
    try {
      const data = await fetchJson(cursor ? `${url}&${new URLSearchParams({ cursor })}` : url)
      if (seq !== requestSeq.current) return
      setItems((prev) => (cursor ? [...prev, ...data.vulnerabilities] : data.vulnerabilities))
      setNextCursor(data.nextCursor)
    } catch (error) {
      console.error('Failed to fetch vulnerabilities', error)
      if (seq === requestSeq.current) setFailed(true)
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [url])

  useEffect(() => {
    load()
  }, [load, version])

  return (
    <div className="space-y-2">
      {items.map((vuln) => (
        <div key={vuln.id} className="rounded-lg border border-slate-800 bg-[#0C121A]/80 p-3">
          <div className="flex items-center justify-between gap-3">
            <a
              href={getVulnerabilityLink(vuln.cveId)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-cyan-200 hover:text-cyan-50"
            >
              {vuln.cveId}
            </a>
            <SeverityPill severity={vuln.severity} />
          </div>
          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 mt-1">
            {showPackage && (
              <span className="font-mono text-slate-200 break-all">{vuln.packageName} {vuln.packageVersion}</span>
            )}
            {vuln.fixedVersion && <span className="break-all">{t('fixedIn', { version: vuln.fixedVersion })}</span>}
            {typeof vuln.score === 'number' && (
              <span className="ml-auto px-2 py-0.5 rounded border border-slate-700 text-[11px] text-slate-100">
                CVSS {vuln.score.toFixed(1)}
              </span>
            )}
          </div>
          {vuln.description && <p className="text-xs text-slate-400 mt-2 leading-relaxed">{vuln.description}</p>}
        </div>
      ))}
      {loading && <p className="text-xs text-slate-500">{t('loading')}</p>}
      {failed && <p className="text-xs text-rose-300">{t('loadFailed')}</p>}
      {!loading && (nextCursor || failed) && (
        <button
          type="button"
          onClick={() => load(nextCursor ?? undefined)}
          className="text-xs text-cyan-400 hover:text-cyan-200 transition-colors underline underline-offset-2"
        >
          {failed ? t('retry') : t('loadMore')}
        </button>
      )}
    </div>
  )
}

/**
 * Packages an update would make safer, followed by the CVEs without a fix.
 * `version` is bumped by the page to reload after a new check.
 */
export default function VulnerablePackages({
  machineId,
  version,
  unfixed,
  restartPending,
  checked
}: {
  machineId: string
  version: number
  unfixed: number
  restartPending: boolean
  checked: boolean
}) {
  const t = useTranslations('vulnerablePackages')
  const [packages, setPackages] = useState<VulnerablePackage[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [unfixedExpanded, setUnfixedExpanded] = useState(false)

  useEffect(() => {
    let active = true
    fetchJson(`/api/vms/${machineId}/vulnerabilities/packages`)
      .then((data) => {
        if (!active) return
        setPackages(data.packages)
        setFailed(false)
      })
      .catch((error) => {
        console.error('Failed to fetch vulnerable packages', error)
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [machineId, version])

  const toggle = (packageId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (!next.delete(packageId)) next.add(packageId)
      return next
    })
  }

  const baseUrl = `/api/vms/${machineId}/vulnerabilities?limit=${CVE_PAGE_SIZE}`

  return (
    <div className="space-y-3">
      {restartPending && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t('restartPending')}</span>
        </div>
      )}

      {failed && <p className="text-xs text-rose-300">{t('loadFailed')}</p>}
      {!packages ? (
        !failed && <p className="text-xs text-slate-500">{t('loading')}</p>
      ) : packages.length === 0 ? (
        <p className="text-sm text-slate-300">{checked ? t('none') : t('incomplete')}</p>
      ) : (
        <ul className="space-y-2 max-h-[480px] overflow-auto pr-1">
          {packages.map((pkg) => {
            const isExpanded = expanded.has(pkg.packageId)
            return (
              <li key={pkg.packageId} className="rounded-lg border border-slate-800 bg-[#0C121A]/80">
                <button
                  type="button"
                  onClick={() => toggle(pkg.packageId)}
                  aria-expanded={isExpanded}
                  className="w-full p-3 flex items-start justify-between gap-3 text-left hover:bg-slate-800/50 transition-colors rounded-lg"
                >
                  <span className="min-w-0 space-y-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-white font-medium break-all">{pkg.name}</span>
                      {pkg.name.startsWith('linux-image-') && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium border bg-cyan-500/10 text-cyan-300 border-cyan-400/30">
                          {t('runningKernel')}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs font-mono text-slate-400 break-all">
                      {pkg.version} → {pkg.fixedVersion}
                    </span>
                    <span className="flex flex-wrap gap-1.5 pt-1">
                      {LEVELS.filter((level) => pkg[level] > 0).map((level) => (
                        <SeverityPill key={level} severity={level} count={pkg[level]} />
                      ))}
                    </span>
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {isExpanded && (
                  <div className="border-t border-slate-800/60 p-3">
                    <CveList url={`${baseUrl}&${new URLSearchParams({ package: pkg.packageId })}`} version={version} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {unfixed > 0 && (
        <div className="rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setUnfixedExpanded(!unfixedExpanded)}
            aria-expanded={unfixedExpanded}
            className="w-full p-3 flex items-center justify-between gap-3 text-left text-sm text-slate-300 hover:bg-slate-800/50 transition-colors rounded-lg"
          >
            <span>{t('unfixed', { count: unfixed })}</span>
            {unfixedExpanded ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            )}
          </button>
          {unfixedExpanded && (
            <div className="border-t border-slate-800/60 p-3 max-h-[480px] overflow-auto">
              <CveList url={`${baseUrl}&fix=none`} version={version} showPackage />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
