import { SEVERITY_LEVELS, severityLevel, type SeverityLevel } from './severity'

export type EventKind =
  | 'passwordLogin'
  | 'rootPassword'
  | 'rootKey'
  | 'rootCommands'
  | 'emptyPasswords'
  | 'setting'
  | 'fileAdded'
  | 'fileModified'
  | 'fileRemoved'
  | 'packageFiles'
  | 'integrity'
  | 'failedAuth'
  | 'rootLogin'
  | 'adminLogin'
  | 'unknown'

export interface EventText {
  kind: EventKind
  /** Placeholders of the title */
  values: Record<string, string | number>
  found: string | null
  expected: string | null
}

function text(kind: EventKind, values: EventText['values'] = {}, found: string | null = null, expected: string | null = null): EventText {
  return { kind, values, found, expected }
}

function driftKind(setting: string, actual: string): EventKind {
  if (setting === 'PasswordAuthentication') return 'passwordLogin'
  if (setting === 'PermitEmptyPasswords') return 'emptyPasswords'
  if (setting !== 'PermitRootLogin') return 'setting'
  if (actual === 'yes') return 'rootPassword'
  return actual === 'forced-commands-only' ? 'rootCommands' : 'rootKey'
}

/** Reads the fixed messages of the agent; anything else stays as it is. */
export function parseEventMessage(type: string, message: string): EventText {
  let match: RegExpMatchArray | null
  if (type === 'drift') {
    match = message.match(/^Config drift detected: (\w+) = (\S+) \(expected: ([^)]+)\)$/)
    if (match) {
      const [, setting, actual, expected] = match
      return text(driftKind(setting, actual), { setting }, `${setting} = ${actual}`, expected)
    }
  }
  if (type === 'integrity') {
    match = message.match(/^File (added|modified|changed|removed): (.+)$/)
    if (match) {
      const kind = match[1] === 'added' ? 'fileAdded' : match[1] === 'removed' ? 'fileRemoved' : 'fileModified'
      return text(kind, { path: match[2] }, match[2])
    }
    match = message.match(/^(\d+) files changed by package updates(?:: (.+))?$/)
    if (match) return text('packageFiles', { count: Number(match[1]) }, match[2]?.replace(/ and (\d+) more$/, ', +$1') ?? null)
    match = message.match(/^Integrity issue detected at (.+)$/)
    if (match) return text('integrity', { path: match[1] }, match[1])
  }
  if (type === 'failed_auth') {
    match = message.match(/^(\d+) failed login attempts from (.+) within (\d+) minutes$/)
    if (match) {
      return text('failedAuth', { count: Number(match[1]), source: match[2], minutes: Number(match[3]) }, match[2])
    }
  }
  if (type === 'root_login' || type === 'admin_login') {
    match = message.match(/^Login as (\S+) from (.+)$/)
    if (match) return text(type === 'root_login' ? 'rootLogin' : 'adminLogin', { source: match[2] }, match[2])
  }
  return text('unknown')
}

/** Commands that remove an SSH finding; `keyFirst` can lock the user out without a key. */
export const SSH_FIXES: Partial<Record<EventKind, string>> = {
  passwordLogin:
    "echo 'PasswordAuthentication no' | sudo tee /etc/ssh/sshd_config.d/10-schluessel.conf\nsudo sshd -t && sudo systemctl reload ssh",
  rootKey: "echo 'PermitRootLogin no' | sudo tee /etc/ssh/sshd_config.d/11-root.conf\nsudo sshd -t && sudo systemctl reload ssh",
  rootPassword: "echo 'PermitRootLogin no' | sudo tee /etc/ssh/sshd_config.d/11-root.conf\nsudo sshd -t && sudo systemctl reload ssh",
}

export interface SecurityEventRow {
  id: string
  type: string
  severity: string
  message: string
  status: string
  createdAt: string
}

export interface EventGroup {
  key: string
  type: string
  message: string
  severity: SeverityLevel
  ids: string[]
  newest: string
  oldest: string
}

export function groupEvents(events: SecurityEventRow[]): EventGroup[] {
  const groups = new Map<string, EventGroup>()
  for (const event of events) {
    const key = JSON.stringify([event.type, event.message])
    const severity = severityLevel(event.severity)
    const group = groups.get(key)
    if (!group) {
      groups.set(key, {
        key,
        type: event.type,
        message: event.message,
        severity,
        ids: [event.id],
        newest: event.createdAt,
        oldest: event.createdAt,
      })
      continue
    }
    group.ids.push(event.id)
    if (SEVERITY_LEVELS.indexOf(severity) > SEVERITY_LEVELS.indexOf(group.severity)) group.severity = severity
    if (event.createdAt > group.newest) group.newest = event.createdAt
    if (event.createdAt < group.oldest) group.oldest = event.createdAt
  }
  return [...groups.values()]
}
