import type { AuditEntry } from '@/types/audit'

/** Actions whose sentence names the machine; for all others it is appended. */
const WITH_MACHINE = [
  'MACHINE_ACCESS_DENIED', 'COMMAND_EXEC', 'COMMAND_START', 'COMMAND_END', 'SHELL_OPEN', 'SHELL_CLOSE',
  'AGENT_UPDATE', 'update_agent', 'SECURITY_SCAN_TRIGGERED', 'AGENT_EVENT',
]

export const SENTENCE_ACTIONS = [
  ...WITH_MACHINE,
  'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'USER_LOGIN_BLOCKED', 'STEP_UP_FAILED', 'STEP_UP_REQUIRED',
  'BULK_PAGE_ACCESS', 'RATE_LIMIT_EXCEEDED', 'REPLAY_DETECTED', 'HMAC_FAILED',
  'SESSION_CREATED', 'SESSION_ENDED', 'BULK_JOB_CREATED', 'BULK_JOB_ABORTED', 'BULK_JOB_DELETED',
  'SERVER_UPDATE_STARTED', 'SERVER_UPDATE_DISMISSED',
  'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_ROLE_CHANGED', 'USER_ACTIVATED', 'USER_DEACTIVATED',
  'USER_PASSWORD_RESET', 'USER_MACHINE_ACCESS_UPDATED', 'MACHINE_DELETED',
]

const string = (value: unknown) => (typeof value === 'string' && value ? value : null)

export interface Sentence {
  /** Key below `auditLogs.entry` */
  key: string
  user: string | null
  /** The account or machine the action was about */
  target: string | null
  action: string
  /** The sentence itself contains the machine */
  namesMachine: boolean
}

export function sentenceOf(entry: AuditEntry): Sentence {
  const details = typeof entry.details === 'object' && entry.details ? entry.details : {}
  const user = entry.username ?? string(details.triggeredBy) ?? string(details.changedBy) ??
    string(details.createdBy) ?? string(details.resetBy) ?? string(details.deletedBy) ?? string(details.username)
  const target = entry.action === 'MACHINE_DELETED'
    ? string(details.hostname)
    : string(details.targetUsername) ?? string(details.deletedUsername)

  let key = SENTENCE_ACTIONS.includes(entry.action) ? entry.action : user ? 'unknownBy' : 'unknown'
  if (entry.action === 'LOGIN_FAILED' && !user) key = 'LOGIN_FAILED_UNKNOWN'

  return { key, user, target, action: entry.action, namesMachine: WITH_MACHINE.includes(entry.action) }
}
