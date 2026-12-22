import { DEFAULT_JOB_TIMEOUT_SECONDS, MAX_CONCURRENCY } from '@/lib/job-run'
import type { Job, JobMode } from './types'

export type NumberField = 'concurrency' | 'batchSize' | 'waitSeconds' | 'stopOnFailurePercent' | 'timeoutMinutes'

/** Numbers stay text while they are typed, so that an empty field is an error and not 0. */
export type FormState = { command: string; mode: JobMode } & Record<NumberField, string>

export type FieldError = 'empty' | 'invalid'

/** What the server accepts, see normalizeStrategy. It has no upper limit for the wave size. */
export const LIMITS: Record<NumberField, { min: number; max: number }> = {
  concurrency: { min: 1, max: MAX_CONCURRENCY },
  batchSize: { min: 1, max: Number.MAX_SAFE_INTEGER },
  waitSeconds: { min: 0, max: 24 * 3600 },
  stopOnFailurePercent: { min: 1, max: 100 },
  timeoutMinutes: { min: 1, max: 360 },
}

const DEFAULTS: Record<NumberField, number> = {
  concurrency: 20,
  batchSize: 2,
  waitSeconds: 60,
  stopOnFailurePercent: 50,
  timeoutMinutes: DEFAULT_JOB_TIMEOUT_SECONDS / 60,
}

const FIELDS = Object.keys(DEFAULTS) as NumberField[]
const ROLLING_ONLY: NumberField[] = ['batchSize', 'waitSeconds', 'stopOnFailurePercent']

const asText = (numbers: Record<NumberField, number>) =>
  Object.fromEntries(FIELDS.map((field) => [field, String(numbers[field])])) as Record<NumberField, string>

export const defaultForm = (): FormState => ({ command: 'uptime', mode: 'parallel', ...asText(DEFAULTS) })

export function formFromJob(job: Job): FormState {
  const strategy = job.strategy ?? {}
  const value = (stored: number | undefined, field: NumberField) => (typeof stored === 'number' ? stored : DEFAULTS[field])
  return {
    command: job.command,
    mode: job.mode === 'rolling' ? 'rolling' : 'parallel',
    ...asText({
      concurrency: value(strategy.concurrency, 'concurrency'),
      batchSize: value(strategy.batchSize, 'batchSize'),
      waitSeconds: value(strategy.waitSeconds, 'waitSeconds'),
      stopOnFailurePercent: value(strategy.stopOnFailurePercent, 'stopOnFailurePercent'),
      timeoutMinutes: typeof strategy.timeoutSeconds === 'number'
        ? Math.ceil(strategy.timeoutSeconds / 60)
        : DEFAULTS.timeoutMinutes,
    }),
  }
}

export function parseWhole(text: string, field: NumberField): number | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= LIMITS[field].min && value <= LIMITS[field].max ? value : null
}

/** Only fields that are on screen can be wrong. */
export function fieldErrors(form: FormState): Partial<Record<NumberField, FieldError>> {
  const errors: Partial<Record<NumberField, FieldError>> = {}
  for (const field of FIELDS) {
    if (form.mode === 'parallel' && ROLLING_ONLY.includes(field)) continue
    if (parseWhole(form[field], field) === null) errors[field] = form[field].trim() ? 'invalid' : 'empty'
  }
  return errors
}

export function numberOf(form: FormState, field: NumberField): number {
  return parseWhole(form[field], field) ?? DEFAULTS[field]
}

/** Who the job runs on. A job made from a group or a query keeps that, the list is then only for reference. */
export function targetsOf(source: Job | null, machineIds: string[]) {
  if (source?.targetType === 'group') return { targetType: 'group', groupId: source.groupId }
  if (source?.targetType === 'dynamic') return { targetType: 'dynamic', dynamicQuery: source.targetQuery }
  return { targetType: 'adhoc', machineIds }
}

export const usesSelection = (source: Job | null) => source?.targetType !== 'group' && source?.targetType !== 'dynamic'

export function jobBody(form: FormState, source: Job | null, machineIds: string[]) {
  return {
    command: form.command,
    mode: form.mode,
    ...targetsOf(source, machineIds),
    strategy: {
      concurrency: numberOf(form, 'concurrency'),
      batchSize: numberOf(form, 'batchSize'),
      waitSeconds: numberOf(form, 'waitSeconds'),
      stopOnFailurePercent: numberOf(form, 'stopOnFailurePercent'),
      timeoutSeconds: numberOf(form, 'timeoutMinutes') * 60,
    },
  }
}
