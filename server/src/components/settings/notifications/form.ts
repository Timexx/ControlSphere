import { NOTIFICATION_EVENTS, type NotificationEventKey, type NotificationMode } from '@/lib/email-templates'

/** As the API returns it: smtpPassword is '***' when one is stored, null otherwise. */
export type ConfigDto = {
  smtpHost: string | null
  smtpPort: number
  smtpUsername: string | null
  smtpPassword: string | null
  smtpFromEmail: string | null
  smtpFromName: string
  smtpTls: boolean
  smtpVerifyCert: boolean
  recipientEmails: string
  eventSettings: string
  digestEnabled: boolean
  digestHour: number
  digestMinute: number
  digestDays: string
  enabled: boolean
}

export type EventSettings = Partial<Record<NotificationEventKey, NotificationMode>>

export type FormState = {
  enabled: boolean
  recipients: string
  events: EventSettings
  digestEnabled: boolean
  time: string
  days: number[]
  host: string
  port: string
  username: string
  password: string
  fromEmail: string
  fromName: string
  tls: boolean
  verifyCert: boolean
}

const KEEP_PASSWORD = '***'

export const WEEKDAYS = [
  { key: 'mon', value: 1 },
  { key: 'tue', value: 2 },
  { key: 'wed', value: 3 },
  { key: 'thu', value: 4 },
  { key: 'fri', value: 5 },
  { key: 'sat', value: 6 },
  { key: 'sun', value: 0 },
] as const

export const CATEGORIES = ['security', 'machines', 'updates', 'administration'] as const

export const EVENT_KEYS = Object.keys(NOTIFICATION_EVENTS) as NotificationEventKey[]

export function isEventKey(value: string): value is NotificationEventKey {
  return Object.prototype.hasOwnProperty.call(NOTIFICATION_EVENTS, value)
}

export function modeOf(events: EventSettings, key: NotificationEventKey): NotificationMode {
  return events[key] ?? NOTIFICATION_EVENTS[key].defaultMode
}

function parseEvents(raw: string): EventSettings {
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' ? (value as EventSettings) : {}
  } catch {
    return {}
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function hasStoredPassword(config: ConfigDto | null): boolean {
  return Boolean(config?.smtpPassword)
}

export function formFromConfig(config: ConfigDto | null): FormState {
  return {
    enabled: config?.enabled ?? false,
    recipients: config?.recipientEmails ?? '',
    events: config ? parseEvents(config.eventSettings) : {},
    digestEnabled: config?.digestEnabled ?? false,
    time: `${pad(config?.digestHour ?? 8)}:${pad(config?.digestMinute ?? 0)}`,
    days: (config?.digestDays ?? '1,2,3,4,5').split(',').filter(Boolean).map(Number).filter((n) => !Number.isNaN(n)),
    host: config?.smtpHost ?? '',
    port: String(config?.smtpPort ?? 587),
    username: config?.smtpUsername ?? '',
    password: '',
    fromEmail: config?.smtpFromEmail ?? '',
    fromName: config?.smtpFromName ?? 'ControlSphere',
    tls: config?.smtpTls ?? true,
    verifyCert: config?.smtpVerifyCert ?? true,
  }
}

export function parseTime(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(time)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  return hour <= 23 && minute <= 59 ? { hour, minute } : null
}

function mailServer(form: FormState) {
  return {
    smtpHost: form.host || null,
    smtpPort: Number(form.port),
    smtpUsername: form.username || null,
    smtpFromEmail: form.fromEmail || null,
    smtpFromName: form.fromName || 'ControlSphere',
    smtpTls: form.tls,
    smtpVerifyCert: form.verifyCert,
  }
}

export function savePayload(form: FormState, stored: boolean) {
  const time = parseTime(form.time) ?? { hour: 8, minute: 0 }
  return {
    ...mailServer(form),
    // '***' tells the server to keep the stored password
    smtpPassword: form.password || (stored ? KEEP_PASSWORD : null),
    recipientEmails: form.recipients,
    eventSettings: form.events,
    digestEnabled: form.digestEnabled,
    digestHour: time.hour,
    digestMinute: time.minute,
    digestDays: form.days.join(','),
    enabled: form.enabled,
  }
}

/** Without a password of its own the test uses the stored one. */
export function testPayload(form: FormState, stored: boolean) {
  return {
    ...mailServer(form),
    smtpPassword: form.password || (stored ? undefined : null),
    recipientEmails: form.recipients,
  }
}

function comparable(form: FormState): string {
  return JSON.stringify({
    ...form,
    events: EVENT_KEYS.map((key) => modeOf(form.events, key)),
    days: [...form.days].sort(),
  })
}

export function isDirty(draft: FormState, saved: FormState): boolean {
  return comparable(draft) !== comparable(saved)
}
