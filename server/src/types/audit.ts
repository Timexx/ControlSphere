/** Areas the audit log can be filtered by. */
export const AUDIT_AREAS = ['access', 'commands', 'updates', 'checks', 'admin'] as const
export type AuditArea = (typeof AUDIT_AREAS)[number]

export const AUDIT_SEVERITIES = ['info', 'warn', 'critical'] as const
export type AuditSeverity = (typeof AUDIT_SEVERITIES)[number]

export interface AuditEntry {
  id: string
  action: string
  severity: AuditSeverity
  createdAt: string
  /** null: the system or a deleted user */
  username: string | null
  machine: { id: string; hostname: string } | null
  /** Parsed JSON, or the text if it is none */
  details: Record<string, unknown> | string | null
}

export interface AuditPage {
  entries: AuditEntry[]
  nextCursor: string | null
  /** Number of all entries that match, not only of this page */
  total: number
}
