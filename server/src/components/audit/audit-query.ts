import { AUDIT_AREAS, AUDIT_SEVERITIES, type AuditArea, type AuditSeverity } from '@/types/audit'

export const PAGE_SIZE = 50

export interface AuditFilters {
  q: string
  area: AuditArea | 'all'
  severity: AuditSeverity | 'all'
  /** Local calendar days, yyyy-mm-dd, both inclusive; empty means open */
  from: string
  to: string
}

export const NO_FILTERS: AuditFilters = { q: '', area: 'all', severity: 'all', from: '', to: '' }

/** Midnight in the browser's time zone, `add` days later; null if the text is no date. */
export function localDay(value: string, add = 0): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])]
  const date = new Date(2000, 0, 1)
  date.setFullYear(year, month, day)
  if (date.getMonth() !== month || date.getDate() !== day) return null
  date.setDate(day + add)
  return date
}

export function readFilters(params: { get(name: string): string | null }): AuditFilters {
  const day = (name: string) => {
    const value = params.get(name) ?? ''
    return localDay(value) ? value : ''
  }
  const area = params.get('area')
  const severity = params.get('severity')
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    area: AUDIT_AREAS.find((a) => a === area) ?? 'all',
    severity: AUDIT_SEVERITIES.find((s) => s === severity) ?? 'all',
    from: day('from'),
    to: day('to'),
  }
}

/** The query of the page itself, without what is not set. */
export function pageQuery(filters: AuditFilters): string {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.area !== 'all') params.set('area', filters.area)
  if (filters.severity !== 'all') params.set('severity', filters.severity)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  return params.toString()
}

export function isFiltered(filters: AuditFilters): boolean {
  return pageQuery(filters) !== ''
}

/** The API takes instants and an exclusive end. */
export function apiQuery(filters: AuditFilters, limit: number, cursor: string | null = null): string {
  const params = new URLSearchParams(pageQuery(filters))
  const from = localDay(filters.from)
  const to = localDay(filters.to, 1)
  if (from) params.set('from', from.toISOString())
  if (to) params.set('to', to.toISOString())
  params.set('limit', String(limit))
  if (cursor) params.set('cursor', cursor)
  return params.toString()
}
