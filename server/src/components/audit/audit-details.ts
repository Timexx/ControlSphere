export type FieldKind = 'text' | 'code' | 'time' | 'duration' | 'role' | 'boolean'

export const KNOWN_FIELDS = [
  'command', 'username', 'ip', 'reason', 'userAgent', 'role', 'level', 'method', 'channel', 'type',
  'commandId', 'sessionId', 'capabilities', 'expiresAt', 'expires', 'duration', 'timestamp', 'triggeredBy',
  'from', 'to', 'version', 'sha256', 'os', 'arch', 'logPath', 'dismissedSha',
  'jobId', 'mode', 'targetType', 'targetCount', 'wasRunning', 'hostname', 'machineId', 'machineIds',
  'targetUsername', 'targetUserId', 'targetRole', 'previousRole', 'newRole', 'changedBy', 'createdBy',
  'resetBy', 'selfReset', 'deletedUsername', 'deletedUserId', 'deletedRole', 'deletedBy',
  'machinesAdded', 'machinesRemoved', 'totalAssigned',
]

const ROLE_FIELDS = ['role', 'targetRole', 'previousRole', 'newRole', 'deletedRole']
const ROLES = ['admin', 'user', 'viewer']

export interface DetailField {
  key: string
  known: boolean
  kind: FieldKind
  value: string
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(asText).join(', ')
  if (value && typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function fieldOf(key: string, raw: unknown): DetailField {
  const known = KNOWN_FIELDS.includes(key)
  const field = (kind: FieldKind, value: string) => ({ key, known, kind, value })
  if (typeof raw === 'boolean') return field('boolean', String(raw))
  if (key === 'command') return field('code', asText(raw))
  if (ROLE_FIELDS.includes(key) && typeof raw === 'string' && ROLES.includes(raw)) return field('role', raw)
  // Session tokens count in seconds since 1970
  if (key === 'expiresAt' && typeof raw === 'number') return timeField(field, raw * 1000, raw)
  if ((key === 'expires' || key === 'timestamp') && typeof raw === 'string') return timeField(field, Date.parse(raw), raw)
  if (key === 'duration' && typeof raw === 'number') return field('duration', String(raw))
  return field('text', asText(raw))
}

function timeField(field: (kind: FieldKind, value: string) => DetailField, millis: number, raw: unknown): DetailField {
  const date = new Date(millis)
  return Number.isNaN(date.getTime()) ? field('text', asText(raw)) : field('time', date.toISOString())
}

/** Empty values are left out, everything else is kept, known or not. */
export function detailFields(details: Record<string, unknown>): DetailField[] {
  return Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0))
    .map(([key, value]) => fieldOf(key, value))
}
