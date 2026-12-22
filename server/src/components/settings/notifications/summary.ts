import { EVENT_KEYS, modeOf, WEEKDAYS, type FormState } from './form'

export type MailLog = {
  id: string
  event: string
  subject: string
  recipients: string
  status: 'sent' | 'failed'
  error: string | null
  createdAt: string
}

export type ServerState = 'ready' | 'failing' | 'missing'

/** logs are newest first */
export function serverState(saved: FormState, logs: MailLog[] | null): ServerState {
  if (!saved.host || !saved.fromEmail) return 'missing'
  return logs?.[0]?.status === 'failed' ? 'failing' : 'ready'
}

/** Events set to the report while there is none: the server drops them. */
export function unsentCount(form: FormState): number {
  if (form.digestEnabled) return 0
  return EVENT_KEYS.filter((key) => modeOf(form.events, key) === 'digest').length
}

export type DaysSummary =
  | { kind: 'daily' }
  | { kind: 'workdays' }
  | { kind: 'list'; keys: Array<(typeof WEEKDAYS)[number]['key']> }

export function daysSummary(days: number[]): DaysSummary {
  const chosen = WEEKDAYS.filter((day) => days.includes(day.value))
  if (chosen.length === 7) return { kind: 'daily' }
  if (chosen.length === 5 && chosen.every((day) => day.value >= 1 && day.value <= 5)) return { kind: 'workdays' }
  return { kind: 'list', keys: chosen.map((day) => day.key) }
}

export type TestFailure = 'connection' | 'incomplete' | 'other'

export function testFailure(status: number | null): TestFailure {
  if (status === 422) return 'connection'
  return status === 400 ? 'incomplete' : 'other'
}
