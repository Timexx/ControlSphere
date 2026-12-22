'use client'

import { useId } from 'react'
import { format } from 'date-fns'
import { TerminalSquare } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSession } from '@/components/SessionProvider'
import { useTerminal } from '@/components/terminal/TerminalProvider'
import Button, { ButtonLink } from '@/components/ui/Button'
import StatusDot from '@/components/ui/StatusDot'
import type { Pulse } from '@/types/overview'
import { curve, peakToday } from './pulse-scale'
import type { MachineTone, OverviewMachine } from './situation'
import { usePercent } from './usePercent'

interface MachineInspectorProps {
  machine: OverviewMachine
  tone: MachineTone
  pulse: Pulse | null
}

function LiveCurve({ values }: { values: number[] }) {
  const id = useId().replace(/:/g, '')
  const ref = Math.max(13, ...values) * 1.05
  const { line, area } = curve(values.map((v) => (v / ref) ** 0.85), 300, 90, 80)

  return (
    <svg aria-hidden viewBox="0 0 300 92" preserveAspectRatio="none" className="h-[84px] w-full overflow-visible min-[600px]:h-[92px]">
      <defs>
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="var(--lo)" stopOpacity={0} />
          <stop offset="1" stopColor="var(--hi)" stopOpacity={0.45} />
        </linearGradient>
        <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="92" y2="10">
          <stop offset="0.25" stopColor="var(--lo)" />
          <stop offset="1" stopColor="var(--hi)" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id}f)`} />
      <path d={line} fill="none" stroke={`url(#${id}s)`} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function MachineInspector({ machine, tone, pulse }: MachineInspectorProps) {
  const t = useTranslations('overview.inspector.machine')
  const percent = usePercent()
  const { role } = useSession()
  const { openTerminal } = useTerminal()
  const online = machine.status === 'online'
  const metric = online ? machine.metrics[0] : undefined
  const history = machine.history ?? []
  const series = pulse?.series.find((s) => s.machineId === machine.id)
  const peak = pulse && series ? peakToday(series.cpu, pulse.start, pulse.bucketMinutes, new Date()) : null

  return (
    <>
      <div>
        <h2 className="break-words text-title">{machine.hostname}</h2>
        <p className="font-mono text-code text-mut">{machine.ip}</p>
        <p className="mt-1.5 flex items-center gap-2 text-side">
          <StatusDot tone={tone} />
          {t(`state.${tone}`)}
        </p>
      </div>

      {online ? (
        <>
          <div>
            <p className="flex items-baseline gap-2">
              <span className="text-[60px] font-light leading-none tracking-[-0.05em] tabular-nums">
                {percent(metric?.cpuUsage)}
              </span>
              <span className="text-mut">{t('cpuLive')}</span>
            </p>
            <div className="mt-2">
              {history.length > 1
                ? <LiveCurve values={history} />
                : <p className="text-side text-mut">{t('waiting')}</p>}
            </div>
          </div>
          <dl className="grid gap-3 text-side text-mut">
            {([['ram', metric?.ramUsage], ['disk', metric?.diskUsage]] as const).map(([key, value]) => (
              <div key={key} className="grid grid-cols-[72px_minmax(0,1fr)_46px] items-center gap-2.5">
                <dt>{t(key)}</dt>
                <dd aria-hidden className="h-1.5 overflow-hidden rounded-full bg-up2">
                  <span className="block h-full rounded-full bg-mut" style={{ width: `${Math.min(100, value ?? 0)}%` }} />
                </dd>
                <dd className="text-right tabular-nums text-ink">{percent(value)}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="text-mut">{t('offlineText')}</p>
      )}

      {peak && (
        <p className="text-side text-mut">
          {t('peak', { value: percent(peak.value), time: format(peak.time, 'HH:mm') })}
        </p>
      )}

      <div className="grid gap-2">
        <ButtonLink href={`/machine/${machine.id}`} variant="primary" size="lg" full>{t('open')}</ButtonLink>
        {online && role && role !== 'viewer' && (
          <Button icon={TerminalSquare} full onClick={() => openTerminal({ id: machine.id, hostname: machine.hostname })}>
            {t('terminal')}
          </Button>
        )}
      </div>
    </>
  )
}
