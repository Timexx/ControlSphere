'use client'

import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { format } from 'date-fns'
import { useTranslations } from 'next-intl'
import Segmented from '@/components/ui/Segmented'
import StatusDot from '@/components/ui/StatusDot'
import TextButton from '@/components/ui/TextButton'
import { cn } from '@/lib/utils'
import type { Pulse, PulseKey } from '@/types/overview'
import PulseCurve from './PulseCurve'
import type { Values } from './pulse-scale'
import type { MachineTone, OverviewMachine } from './situation'
import { usePercent } from './usePercent'
import { useWidth } from './useWidth'

const NARROW_BELOW = 440
const KEY_STEP = 3
const METRIC: Record<PulseKey, 'cpuUsage' | 'ramUsage' | 'diskUsage'> = { cpu: 'cpuUsage', ram: 'ramUsage', disk: 'diskUsage' }

interface PulsePlotProps {
  machines: OverviewMachine[]
  tones: Record<string, MachineTone>
  pulse: Pulse | null
  pulseFailed: boolean
  onRetry(): void
  selectedId: string | null
  onSelect(id: string): void
  highlight: string[] | null
}

export default function PulsePlot({
  machines, tones, pulse, pulseFailed, onRetry, selectedId, onSelect, highlight,
}: PulsePlotProps) {
  const t = useTranslations('overview.plot')
  const percent = usePercent()
  const gradientId = useId().replace(/:/g, '')
  const [mode, setMode] = useState<PulseKey>('cpu')
  const [hovered, setHovered] = useState<string | null>(null)
  const [cursor, setCursor] = useState<{ index: number; id: string | null } | null>(null)
  const [ref, width] = useWidth()
  const rows = useRef<Array<HTMLButtonElement | null>>([])

  const narrow = width < NARROW_BELOW
  const rowHeight = narrow ? 58 : 36
  const top = narrow ? 0 : 44
  const amplitude = narrow ? 36 : 74
  const left = narrow ? 0 : 188
  const plotWidth = Math.max(0, width - left - (narrow ? 0 : 84))
  const height = top + machines.length * rowHeight

  const series = useMemo(() => new Map(pulse?.series.map((s) => [s.machineId, s])), [pulse])
  const empty = useMemo<Values>(() => [], [])
  const missing = useMemo<Values>(() => {
    const length = pulse?.series[0]?.cpu.length ?? 0
    return Array.from({ length }, () => null)
  }, [pulse])
  const count = missing.length
  const scrub = cursor && cursor.index < count ? cursor.index : null

  const start = pulse ? new Date(pulse.start).getTime() : 0
  const bucketMs = (pulse?.bucketMinutes ?? 0) * 60_000
  const timeAt = (index: number) => format(new Date(start + index * bucketMs), 'HH:mm')

  const value = (machine: OverviewMachine): string => {
    if (scrub !== null) return percent(series.get(machine.id)?.[mode][scrub])
    if (machine.status !== 'online') return t('offline')
    return percent(machine.metrics[0]?.[METRIC[mode]])
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!count || !plotWidth) return
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - left
    const index = Math.round((x / plotWidth) * (count - 1))
    setCursor(index < 0 || index >= count ? null : { index, id: null })
  }

  const onKeyDown = (event: KeyboardEvent, row: number, id: string) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      rows.current[(row + step + machines.length) % machines.length]?.focus()
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && count) {
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -KEY_STEP : KEY_STEP
      const index = Math.max(0, (scrub ?? count - 1) + step)
      setCursor(index >= count - 1 ? null : { index, id })
    } else if (event.key === 'Escape') {
      setCursor(null)
    }
  }

  const ticks = useMemo(() => {
    if (!count) return []
    const span = (count - 1) * bucketMs
    const every = plotWidth < 420 ? 6 : 4
    const first = new Date(start)
    first.setMinutes(0, 0, 0)
    const list: Array<{ share: number; label: string }> = []
    for (let time = first.getTime(); time <= start + span; time += 3_600_000) {
      const share = (time - start) / span
      // Room for the label "now" at the end
      if (share >= 0 && share < 0.9 && new Date(time).getHours() % every === 0) {
        list.push({ share, label: format(new Date(time), 'HH:mm') })
      }
    }
    return list
  }, [count, bucketMs, start, plotWidth])

  const announced = cursor?.id ? machines.find((m) => m.id === cursor.id) : undefined
  const lit = hovered ? [hovered] : highlight
  const cursorX = scrub === null ? 0 : (scrub / Math.max(1, count - 1)) * plotWidth

  return (
    <section aria-label={t('title')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-side text-mut">
        <p>
          <span className="font-medium text-ink">{t('title')}</span> {t(`legend.${mode}`)}
        </p>
        <div className="min-[600px]:ml-auto">
          <Segmented<PulseKey>
            label={t('measure')}
            options={[
              { value: 'cpu', label: t('cpu') },
              { value: 'ram', label: t('ram') },
              { value: 'disk', label: t('disk') },
            ]}
            value={mode}
            onChange={setMode}
          />
        </div>
      </div>

      {pulseFailed && (
        <p role="status" className="mt-3 text-side text-mut">
          {pulse ? t('stale') : t('failed')} <TextButton onClick={onRetry}>{t('retry')}</TextButton>
        </p>
      )}

      <div
        ref={ref}
        className="relative mt-2 touch-pan-y"
        style={{ height }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setCursor(null)}
      >
        {width > 0 && (
          <svg
            aria-hidden
            className="pointer-events-none absolute top-0 overflow-visible"
            style={{ left }}
            width={plotWidth}
            height={height}
          >
            {pulse && machines.map((m, i) => (
              <PulseCurve
                key={m.id}
                id={`${gradientId}-${i}`}
                values={series.get(m.id)?.[mode] ?? (count ? missing : empty)}
                mode={mode}
                width={plotWidth}
                base={top + (i + 1) * rowHeight}
                amplitude={amplitude}
                offline={m.status !== 'online'}
                selected={m.id === selectedId}
                dimmed={lit !== null && !lit.includes(m.id)}
              />
            ))}
            {scrub !== null && (
              <line x1={cursorX} x2={cursorX} y1={top ? 14 : 0} y2={height} stroke="var(--mut)" />
            )}
          </svg>
        )}

        {machines.map((m, i) => (
          <button
            key={m.id}
            ref={(node) => { rows.current[i] = node }}
            type="button"
            aria-pressed={m.id === selectedId}
            onClick={() => onSelect(m.id)}
            onKeyDown={(event) => onKeyDown(event, i, m.id)}
            onMouseEnter={() => setHovered(m.id)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(m.id)}
            onBlur={() => { setHovered(null); setCursor(null) }}
            className={cn(
              'absolute -left-3 -right-3 flex gap-2 rounded-[10px] px-3 text-left text-body leading-tight text-mut hover:text-ink',
              narrow ? 'items-start pt-1.5' : 'items-end pb-[5px]',
              m.id === selectedId && 'font-medium text-ink',
            )}
            style={{ top: top + i * rowHeight, height: rowHeight }}
          >
            <span className="flex h-[1.25em] items-center">
              <StatusDot tone={tones[m.id] ?? 'off'} />
            </span>
            <span className={cn('truncate', !narrow && 'max-w-[150px]')}>{m.hostname}</span>
            <span className="sr-only">{t(`tone.${tones[m.id] ?? 'off'}`)}</span>
            <span className="ml-auto tabular-nums">{value(m)}</span>
          </button>
        ))}

        {scrub !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute -top-1.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-[7px] bg-btn px-2 py-0.5 text-side tabular-nums text-onbtn"
            style={{ left: Math.max(24, Math.min(width - 24, left + cursorX)) }}
          >
            {timeAt(scrub)}
          </div>
        )}
      </div>

      {count > 0 && width > 0 && (
        <div aria-hidden className="relative mt-2 h-5 text-side tabular-nums text-mut">
          {ticks.map((tick) => (
            <span
              key={tick.share}
              className={cn('absolute whitespace-nowrap', (tick.share > 0.04 || !narrow) && '-translate-x-1/2')}
              style={{ left: left + tick.share * plotWidth }}
            >
              {tick.label}
            </span>
          ))}
          <span className="absolute -translate-x-full whitespace-nowrap" style={{ left: left + plotWidth }}>
            {t('now')}
          </span>
        </div>
      )}

      <p role="status" className="sr-only">
        {announced && scrub !== null
          ? t('announce', { name: announced.hostname, value: value(announced), time: timeAt(scrub) })
          : ''}
      </p>
    </section>
  )
}
