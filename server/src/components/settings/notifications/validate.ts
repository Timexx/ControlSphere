import { parseTime, type FormState } from './form'

export type Field = 'recipients' | 'host' | 'port' | 'fromEmail' | 'days' | 'time'
export type Problem = 'required' | 'email' | 'port' | 'days' | 'time'
export type FieldError = { problem: Problem; value?: string }
export type Errors = Partial<Record<Field, FieldError>>

export const SERVER_FIELDS: Field[] = ['host', 'port', 'fromEmail']

export function parseRecipients(raw: string): string[] {
  return raw.split(',').map((s) => s.trim()).filter(Boolean)
}

export function isEmail(value: string): boolean {
  return /^[^\s@,;<>]+@[^\s@,;<>]+$/.test(value)
}

function connectionErrors(form: FormState, required: boolean): Errors {
  const errors: Errors = {}
  const recipients = parseRecipients(form.recipients)
  const wrong = recipients.find((address) => !isEmail(address))
  if (wrong) errors.recipients = { problem: 'email', value: wrong }
  else if (required && recipients.length === 0) errors.recipients = { problem: 'required' }

  if (required && !form.host.trim()) errors.host = { problem: 'required' }

  const port = Number(form.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.port = { problem: 'port' }

  if (form.fromEmail && !isEmail(form.fromEmail)) errors.fromEmail = { problem: 'email', value: form.fromEmail }
  else if (required && !form.fromEmail) errors.fromEmail = { problem: 'required' }
  return errors
}

export function saveErrors(form: FormState): Errors {
  const errors = connectionErrors(form, form.enabled)
  if (!parseTime(form.time)) errors.time = { problem: 'time' }
  // Without a day the server would still send once a day
  if (form.digestEnabled && form.days.length === 0) errors.days = { problem: 'days' }
  return errors
}

export function testErrors(form: FormState): Errors {
  return connectionErrors(form, true)
}
