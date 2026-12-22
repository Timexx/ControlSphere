import type { PulseKey } from '@/types/overview'

export type Values = Array<number | null>

/** Absolute load at which the colour is fully warm. A half full disk is nothing to worry about. */
export const WARM_AT: Record<PulseKey, number> = { cpu: 72, ram: 88, disk: 88 }

/** Gauss over ±4 buckets; gaps stay gaps. */
export function smooth(values: Values): Values {
  return values.map((v, i) => {
    if (v == null) return null
    let sum = 0
    let weight = 0
    for (let k = -4; k <= 4; k++) {
      const y = values[i + k]
      if (y == null) continue
      const g = Math.exp((-k * k) / 2.6)
      sum += y * g
      weight += g
    }
    return sum / weight
  })
}

/** Value that fills the full row height. CPU and RAM are relative to the machine's own maximum. */
export function reference(key: PulseKey, smoothed: Values): number {
  if (key === 'disk') return 100
  const max = smoothed.reduce<number>((m, v) => (v != null && v > m ? v : m), 0)
  return key === 'cpu' ? Math.max(13, max * 1.05) : Math.max(40, max)
}

export function relativeHeight(key: PulseKey, value: number, ref: number): number {
  const share = Math.max(0, value) / ref
  return key === 'cpu' ? share ** 0.85 : share
}

export function heights(key: PulseKey, values: Values): { heights: Values; warm: number } {
  const smoothed = smooth(values)
  const ref = reference(key, smoothed)
  return {
    heights: smoothed.map((v) => (v == null ? null : relativeHeight(key, v, ref))),
    warm: relativeHeight(key, WARM_AT[key], ref),
  }
}

export function morph(from: Values, to: Values, progress: number): Values {
  return to.map((v, i) => {
    if (v == null) return null
    const start = from[i] ?? 0
    return start + (v - start) * progress
  })
}

type Point = [number, number]

function path(points: Point[]): string {
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    const x = ((ax + bx) / 2).toFixed(1)
    d += `C${x} ${ay.toFixed(1)} ${x} ${by.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`
  }
  return d
}

export interface Curve {
  line: string
  area: string
  /** Stretches of the baseline without a value */
  gaps: string
}

export function curve(values: Values, width: number, base: number, amplitude: number): Curve {
  const step = width / Math.max(1, values.length - 1)
  let line = ''
  let area = ''
  let gaps = ''
  let segment: Point[] = []
  let end = 0

  const gap = (to: number) => {
    if (!line || to - end > 1.5 * step) gaps += `M${end.toFixed(1)} ${base}H${to.toFixed(1)}`
  }

  const flush = () => {
    if (!segment.length) return
    const first = segment[0][0]
    // A single value would be invisible as a path
    if (segment.length === 1) segment.push([first + 1, segment[0][1]])
    const last = segment[segment.length - 1][0]
    const d = path(segment)
    line += d
    area += `${d}L${last.toFixed(1)} ${base}L${first.toFixed(1)} ${base}Z`
    gap(first)
    end = last
    segment = []
  }

  values.forEach((v, i) => {
    if (v == null) flush()
    else segment.push([i * step, base - v * amplitude])
  })
  flush()
  gap(width)
  return { line, area, gaps }
}

/** Highest value since local midnight. */
export function peakToday(
  values: Values,
  start: string,
  bucketMinutes: number,
  now: Date,
): { value: number; time: Date } | null {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const from = new Date(start).getTime()
  let value: number | null = null
  let time = 0
  values.forEach((v, i) => {
    const at = from + i * bucketMinutes * 60_000
    if (v != null && at >= midnight && (value === null || v > value)) {
      value = v
      time = at
    }
  })
  return value === null ? null : { value, time: new Date(time) }
}
