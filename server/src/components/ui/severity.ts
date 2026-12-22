export type SeveritySegment = { key: 'critical' | 'high' | 'rest'; width: number }

/** Widths in percent of the longest bar; empty parts are left out, tiny ones stay visible. */
export function severitySegments(critical: number, high: number, rest: number, max: number): SeveritySegment[] {
  const scale = Math.max(max, critical + high + rest)
  const parts = [
    { key: 'critical', count: critical, min: 0.6 },
    { key: 'high', count: high, min: 0.4 },
    { key: 'rest', count: rest, min: 0.4 },
  ] as const
  return parts
    .filter((part) => part.count > 0)
    .map((part) => ({ key: part.key, width: Math.max(part.min, (part.count / scale) * 100) }))
}
