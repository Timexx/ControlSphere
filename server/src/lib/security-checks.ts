import type { EventStats } from './event-stats'
import type { VulnerabilityCounts } from './vulnerability-counts'

/** Whether each security check really works on a machine. */

export const SECURITY_CHECKS = ['packages', 'integrity', 'config', 'logins', 'vulnerabilities'] as const
export type SecurityCheckId = (typeof SECURITY_CHECKS)[number]

/**
 * unavailable: cannot work on this machine · error: failed ·
 * stale: no result for a long time · unknown: never reported
 */
export type SecurityCheckStatus = 'ok' | 'unavailable' | 'error' | 'stale' | 'unknown'

export interface SecurityCheck {
  id: SecurityCheckId
  status: SecurityCheckStatus
  /** Technical detail from the agent, or a reason the user interface translates */
  detail: string | null
  at: string | null
}

export type SecurityStatus = 'good' | 'warn' | 'critical' | 'unknown'

const SCAN_MAX_AGE_MS = 3 * 60 * 60 * 1000
const VULNERABILITY_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000
const DETAIL_MAX = 300

function parse(raw: string | null | undefined): Record<string, any> {
  try {
    const value = raw ? JSON.parse(raw) : null
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

/** Keeps the known checks of an agent report, for Machine.securityChecks. */
export function readChecks(raw: unknown): Record<string, { status: string; detail: string | null; at: string }> | null {
  if (!raw || typeof raw !== 'object') return null
  const result: Record<string, { status: string; detail: string | null; at: string }> = {}
  for (const id of SECURITY_CHECKS) {
    const check = (raw as Record<string, any>)[id]
    if (id === 'vulnerabilities' || !['ok', 'unavailable', 'error'].includes(check?.status)) continue
    // The time of the server counts, clocks of machines may be wrong
    result[id] = {
      status: check.status,
      detail: typeof check.detail === 'string' && check.detail ? check.detail.slice(0, DETAIL_MAX) : null,
      at: new Date().toISOString(),
    }
  }
  return Object.keys(result).length ? result : null
}

export function listChecks(
  machine: { securityChecks?: string | null; vulnCheck?: string | null },
  now = Date.now(),
): SecurityCheck[] {
  const reported = parse(machine.securityChecks)
  const vulnerabilities = parse(machine.vulnCheck)
  return SECURITY_CHECKS.map((id) => {
    const own = id === 'vulnerabilities'
    const check = own ? vulnerabilities : reported[id]
    if (!check?.status) return { id, status: 'unknown', detail: null, at: null }
    const detail = own ? check.reason ?? (check.uncovered?.length ? 'kernel_not_covered' : null) : check.detail ?? null
    const tooOld = now - new Date(check.at).getTime() > (own ? VULNERABILITY_MAX_AGE_MS : SCAN_MAX_AGE_MS)
    return { id, status: check.status === 'ok' && tooOld ? 'stale' : check.status, detail, at: check.at }
  })
}

/** Green needs both: nothing found, and every check has really looked. */
export function securityStatus(
  events: Pick<EventStats, 'highest'>,
  vulnerabilities: Pick<VulnerabilityCounts, 'critical' | 'high'>,
  checks: SecurityCheck[],
): SecurityStatus {
  if (events.highest === 'critical' || events.highest === 'high' || vulnerabilities.critical > 0) return 'critical'
  if (events.highest === 'medium' || vulnerabilities.high > 0) return 'warn'
  return checks.every((check) => check.status === 'ok') ? 'good' : 'unknown'
}
