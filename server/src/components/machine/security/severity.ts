export const SEVERITY_LEVELS = ['unknown', 'info', 'low', 'medium', 'high', 'critical'] as const
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number]

export function severityLevel(value: string): SeverityLevel {
  const lower = value.toLowerCase()
  return SEVERITY_LEVELS.find((level) => level === lower) ?? 'unknown'
}

export const severityText: Record<SeverityLevel, string> = {
  critical: 'text-crit',
  high: 'text-warn',
  medium: 'text-ink',
  low: 'text-mut',
  info: 'text-mut',
  unknown: 'text-mut',
}
