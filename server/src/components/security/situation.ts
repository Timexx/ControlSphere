import type { TabId, VulnFilter } from '@/components/machine/security/tab-state'
import type { SecurityCheck, SecurityCheckId, SecurityStatus } from '@/lib/security-checks'
import type { VulnerabilityCounts } from '@/lib/vulnerability-counts'
import type { Finding, FindingSeverity, SecuritySource, SecuritySources } from '@/types/overview'

/** One entry of GET /api/security/overview, as far as this page reads it. */
export interface SecurityMachine {
  machineId: string
  hostname: string
  agentStatus: string
  securityStatus: SecurityStatus
  openEvents: number
  highestSeverity: string
  lastScanAt: string | null
  securityUpdates: number
  vulnerabilities: VulnerabilityCounts
  checks: SecurityCheck[]
}

export const machineHref = (id: string, tab?: TabId) =>
  `/machine/${encodeURIComponent(id)}${tab ? `#${tab}` : ''}`

export const isOnline = (machine: SecurityMachine) => machine.agentStatus === 'online'

export const failedChecks = (machine: SecurityMachine) => machine.checks.filter((check) => check.status !== 'ok')

/** An offline machine counts as not checked, whatever it reported before. */
export const fullyChecked = (machine: SecurityMachine) => isOnline(machine) && failedChecks(machine).length === 0

export function shownStatus(machine: SecurityMachine): SecurityStatus {
  return machine.securityStatus === 'good' && !isOnline(machine) ? 'unknown' : machine.securityStatus
}

const STATUS_RANK: Record<SecurityStatus, number> = { critical: 0, warn: 1, unknown: 2, good: 3 }

export function sortMachines(machines: SecurityMachine[]): SecurityMachine[] {
  return [...machines].sort((a, b) =>
    STATUS_RANK[shownStatus(a)] - STATUS_RANK[shownStatus(b)]
    || b.vulnerabilities.critical - a.vulnerabilities.critical
    || b.vulnerabilities.high - a.vulnerabilities.high
    || a.hostname.localeCompare(b.hostname))
}

const KERNEL_SOURCE = /^linux(-signed(-[a-z0-9]+)?)?$/

/**
 * Critical vulnerabilities of the kernel. Debian and Ubuntu name its source
 * differently and may share CVEs, so with several sources only a lower bound is known.
 */
export function kernelCritical(sources: SecuritySource[]): { count: number; exact: boolean } {
  const kernels = sources.filter((source) => KERNEL_SOURCE.test(source.name) && source.critical > 0)
  return { count: Math.max(0, ...kernels.map((source) => source.critical)), exact: kernels.length < 2 }
}

export type Sentence = { key: string; values?: Record<string, number> }

export interface Headline {
  title: Sentence
  details: Sentence[]
}

const KERNEL_SHARE = 0.8
const KERNEL_MINIMUM = 5

const hasFindings = (machine: SecurityMachine) =>
  machine.openEvents > 0 && ['critical', 'high', 'medium'].includes(machine.highestSeverity)

/** `found` is null when the numbers over all machines could not be loaded. */
export function buildHeadline(machines: SecurityMachine[], found: SecuritySources | null): Headline {
  const unchecked = machines.filter((machine) => !fullyChecked(machine)).length
  const rest: Sentence[] = unchecked ? [{ key: 'unchecked', values: { count: unchecked } }] : []
  const affected = machines.filter((machine) => machine.vulnerabilities.critical > 0).length

  if (!found) {
    return affected
      ? { title: { key: 'criticalMachines', values: { count: affected } }, details: rest }
      : { title: { key: 'unknown' }, details: rest }
  }

  if (found.critical > 0) {
    const kernel = kernelCritical(found.sources)
    if (kernel.count >= KERNEL_MINIMUM && kernel.count >= found.critical * KERNEL_SHARE) {
      const key = kernel.exact ? 'kernelShare' : 'kernelShareAtLeast'
      return {
        title: { key: 'kernel' },
        details: [{ key, values: { count: kernel.count, total: found.critical } }, ...rest],
      }
    }
    const title: Sentence = affected
      ? { key: 'critical', values: { count: found.critical, machines: affected } }
      : { key: 'criticalOnly', values: { count: found.critical } }
    return { title, details: rest }
  }

  if (found.high > 0) {
    return { title: { key: 'high', values: { count: found.high } }, details: [{ key: 'noCritical' }, ...rest] }
  }

  const withFindings = machines.filter(hasFindings).length
  if (withFindings) {
    return { title: { key: 'findings', values: { count: withFindings } }, details: [{ key: 'noGaps' }, ...rest] }
  }
  if (unchecked === machines.length) return { title: { key: 'noneChecked' }, details: [] }
  return { title: { key: found.total > 0 ? 'calm' : 'clean' }, details: rest }
}

export interface SourceRow {
  source: SecuritySource
  critical: number
  high: number
  rest: number
}

const rowTotal = (row: SourceRow) => row.critical + row.high + row.rest

export function sourceRows(sources: SecuritySource[], filter: VulnFilter): SourceRow[] {
  return sources
    .map((source) => ({
      source,
      critical: source.critical,
      high: filter === 'critical' ? 0 : source.high,
      rest: filter === 'all' ? Math.max(0, source.total - source.critical - source.high) : 0,
    }))
    .filter((row) => rowTotal(row) > 0)
    .sort((a, b) =>
      (filter === 'all' ? rowTotal(b) - rowTotal(a) : 0)
      || b.critical - a.critical
      || b.high - a.high
      || a.source.name.localeCompare(b.source.name))
}

const SEVERITY_RANK: Record<FindingSeverity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 }

/** The situation endpoint returns at most this many findings. */
const FINDINGS_LIMIT = 100

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) =>
    SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.machineIds.length - a.machineIds.length)
}

export type CellState = 'ok' | 'finding' | 'offline' | 'inactive' | 'error' | 'stale' | 'unknown'

export interface Cell {
  id: SecurityCheckId
  state: CellState
  critical: boolean
  /** Where a finding is shown on the machine page */
  tab: TabId | null
}

const EVENT_TYPES: Partial<Record<SecurityCheckId, string[]>> = {
  integrity: ['integrity'],
  config: ['drift'],
  logins: ['failed_auth', 'root_login', 'admin_login'],
}

/** `findings` is null when they are not known. */
export function coverageCells(machine: SecurityMachine, findings: Finding[] | null): Cell[] {
  return machine.checks.map(({ id, status }) => {
    const cell = (state: CellState, tab: TabId | null = null, critical = false): Cell => ({ id, state, tab, critical })
    if (!isOnline(machine)) return cell('offline')
    if (status === 'error') return cell('error')
    if (status === 'stale') return cell('stale')
    if (status !== 'ok') return cell('inactive')

    if (id === 'vulnerabilities') {
      const { total, critical } = machine.vulnerabilities
      return total > 0 ? cell('finding', 'luecken', critical > 0) : cell('ok')
    }
    if (id === 'packages') return machine.securityUpdates > 0 ? cell('finding', 'pakete') : cell('ok')

    if (!findings) return cell('unknown')
    const own = findings.filter((finding) =>
      SEVERITY_RANK[finding.severity] >= SEVERITY_RANK.medium
      && finding.machineIds.includes(machine.machineId)
      && EVENT_TYPES[id]?.includes(finding.type))
    if (own.length) {
      return cell('finding', 'ereignisse', own.some((finding) => finding.severity === 'critical'))
    }
    // A cut off list cannot prove that there is nothing
    return cell(findings.length >= FINDINGS_LIMIT ? 'unknown' : 'ok')
  })
}
