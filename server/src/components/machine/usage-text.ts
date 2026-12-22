import { calculateWeightedRegression, forecastThreshold, type HistoricalMetric, type UsageKey } from '@/lib/analytics'

export type UsageFact =
  | { kind: 'none' }
  | { kind: 'full'; value: number }
  | { kind: 'forecast'; threshold: number; hours: number }
  | { kind: 'rising'; rise: number }
  | { kind: 'peak'; value: number; time: string }

const FULL = 85
const FORECAST_TARGET = 90
const RISE_POINTS = 2
const RISE_ABOVE = 60
const MIN_FIT = 0.35

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** The one thing worth saying about a curve. */
export function usageFact(points: HistoricalMetric[], key: UsageKey): UsageFact {
  if (points.length < 3) return { kind: 'none' }
  const latest = points[points.length - 1][key]

  if (key === 'diskUsage') {
    if (latest >= FULL) return { kind: 'full', value: Math.round(latest) }
    const forecast = forecastThreshold(points, key, FORECAST_TARGET)
    const fit = calculateWeightedRegression(points, key)?.r2 ?? 0
    if (forecast && !forecast.insufficientData && fit >= MIN_FIT) {
      return { kind: 'forecast', threshold: FORECAST_TARGET, hours: forecast.hoursRemaining }
    }
  }

  const quarter = Math.max(1, Math.floor(points.length / 4))
  const rise = mean(points.slice(-quarter).map((p) => p[key])) - mean(points.slice(0, quarter).map((p) => p[key]))
  if (rise > RISE_POINTS && latest > RISE_ABOVE) return { kind: 'rising', rise: Math.round(rise) }

  const peak = points.reduce((best, p) => (p[key] > best[key] ? p : best))
  return { kind: 'peak', value: Math.round(peak[key]), time: peak.timestamp }
}
