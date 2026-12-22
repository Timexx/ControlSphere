'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PulseKey } from '@/types/overview'
import { curve, heights, morph, type Values } from './pulse-scale'

const MORPH_MS = 900

/** Follows the target, animated when only the measure changed. */
function useMorph(target: Values, mode: PulseKey): Values {
  const [shown, setShown] = useState(target)
  const current = useRef(target)
  const lastMode = useRef(mode)

  useEffect(() => {
    const show = (values: Values) => {
      current.current = values
      setShown(values)
    }
    const changed = lastMode.current !== mode
    lastMode.current = mode
    if (!changed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(target)
      return
    }
    const from = current.current
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / MORPH_MS))
      show(t === 1 ? target : morph(from, target, 1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, mode])

  return shown
}

interface PulseCurveProps {
  id: string
  values: Values
  mode: PulseKey
  width: number
  /** y of the baseline */
  base: number
  amplitude: number
  offline: boolean
  selected: boolean
  dimmed: boolean
}

function PulseCurve({ id, values, mode, width, base, amplitude, offline, selected, dimmed }: PulseCurveProps) {
  const target = useMemo(() => heights(mode, values), [mode, values])
  const shown = useMorph(target.heights, mode)
  const height = amplitude * 0.96
  const { line, area, gaps } = curve(shown, width, base - 0.5, height)
  const calm = mode === 'cpu' ? 0.3 : 0.7
  const gradient = { gradientUnits: 'userSpaceOnUse' as const, x1: 0, x2: 0, y1: base, y2: base - target.warm * height }

  return (
    <g className={dimmed ? 'opacity-20 transition-opacity' : 'transition-opacity'}>
      <defs>
        <linearGradient id={`${id}f`} {...gradient}>
          <stop offset="0" stopColor="var(--lo)" stopOpacity={0.03} />
          <stop offset={calm + 0.1} stopColor="var(--lo)" stopOpacity={0.3} />
          <stop offset="1" stopColor="var(--hi)" stopOpacity={0.62} />
        </linearGradient>
        <linearGradient id={`${id}s`} {...gradient}>
          <stop offset={calm} stopColor="var(--lo)" />
          <stop offset="1" stopColor="var(--hi)" />
        </linearGradient>
      </defs>
      <path d={area} fill="var(--bg)" />
      <path d={area} fill={`url(#${id}f)`} />
      <path d={line} fill="none" stroke={`url(#${id}s)`} strokeWidth={selected ? 2.3 : 1.4} strokeLinejoin="round" />
      {offline && (
        <path d={gaps} fill="none" stroke="var(--mut)" strokeDasharray="1 5" strokeLinecap="round" />
      )}
    </g>
  )
}

export default memo(PulseCurve)
