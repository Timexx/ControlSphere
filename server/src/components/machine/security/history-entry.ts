export const KNOWN_ACTIONS = [
  'LOGIN', 'LOGIN_FAILED', 'STEP_UP_FAILED', 'STEP_UP_REQUIRED', 'COMMAND_EXEC', 'COMMAND_START', 'COMMAND_END',
  'SHELL_OPEN', 'SHELL_CLOSE', 'AGENT_EVENT', 'AGENT_UPDATE', 'SESSION_CREATED', 'SESSION_ENDED',
  'RATE_LIMIT_EXCEEDED', 'REPLAY_DETECTED', 'HMAC_FAILED', 'BULK_JOB_CREATED', 'BULK_JOB_ABORTED',
  'BULK_JOB_DELETED', 'SECURITY_SCAN_TRIGGERED', 'MACHINE_ACCESS_DENIED', 'update_agent',
]

export interface HistoryEntry {
  user: string | null
  command: string | null
  /** Details that are not structured, shown as they are */
  raw: string | null
}

export function readDetails(details: string | null): HistoryEntry {
  const empty = { user: null, command: null, raw: null }
  if (!details) return empty
  let parsed: unknown
  try {
    parsed = JSON.parse(details)
  } catch {
    return { ...empty, raw: details }
  }
  if (!parsed || typeof parsed !== 'object') return { ...empty, raw: details }
  const record = parsed as Record<string, unknown>
  const string = (value: unknown) => (typeof value === 'string' && value ? value : null)
  return {
    user: string(record.triggeredBy) ?? string(record.username),
    command: string(record.command),
    raw: null,
  }
}
