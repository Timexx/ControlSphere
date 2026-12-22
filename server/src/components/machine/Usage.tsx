'use client'

import { useCallback, useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import ErrorState from '@/components/ui/ErrorState'
import Segmented from '@/components/ui/Segmented'
import type { HistoricalMetric, UsageKey } from '@/lib/analytics'
import { formatBytes } from '@/lib/utils'
import UsageCard from './UsageCard'
import type { MachineMetric } from './types'

export type UsageRange = '24h' | '7d' | '30d' | '1y'

const REFRESH_MS = 5 * 60_000
const GIB = 1024 ** 3

interface Props {
  machineId: string
  online: boolean
  metric: MachineMetric | undefined
}

export default function Usage({ machineId, online, metric }: Props) {
  const t = useTranslations('machinePage.usage')
  const format = useFormatter()
  const [range, setRange] = useState<UsageRange>('24h')
  const [data, setData] = useState<{ range: UsageRange; points: HistoricalMetric[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const res = await fetch(`/api/machines/${machineId}/analytics?range=${range}`, { signal: controller.signal })
        if (res.status === 401) {
          window.location.href = '/login'
          return
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body: { points: HistoricalMetric[] } = await res.json()
        setData({ range, points: body.points })
        setFailed(false)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    setFailed(false)
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [machineId, range, attempt])

  const points = data?.range === range ? data.points : null
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const size = (gigabytes: number) => formatBytes(gigabytes * GIB, 1)
  const disks = metric?.disks ?? []
  const cards: Array<{ key: UsageKey; title: string; value: number | null; unit: string }> = [
    { key: 'cpuUsage', title: t('cpu'), value: metric?.cpuUsage ?? null, unit: '%' },
    {
      key: 'ramUsage',
      title: t('ram'),
      value: metric?.ramUsage ?? null,
      unit: metric && metric.ramTotal > 0 ? t('ofTotal', { total: size(metric.ramTotal) }) : '%',
    },
    { key: 'diskUsage', title: t('disk'), value: metric?.diskUsage ?? null, unit: t('used') },
  ]

  return (
    <section aria-labelledby="usage-heading" className="mb-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <h2 id="usage-heading" className="text-section">{t('title')}</h2>
        <Segmented<UsageRange>
          label={t('range')}
          value={range}
          onChange={setRange}
          options={[
            { value: '24h', label: t('day') },
            { value: '7d', label: t('week') },
            { value: '30d', label: t('month') },
            { value: '1y', label: t('year') },
          ]}
        />
      </div>
      {failed && !points && <ErrorState text={t('failed')} onRetry={retry} />}
      <div className="grid gap-2.5 page-md:grid-cols-3 page-lg:gap-3.5">
        {cards.map((card) => (
          <UsageCard
            key={card.key}
            title={card.title}
            usageKey={card.key}
            value={card.value === null ? null : format.number(card.value, { maximumFractionDigits: 0 })}
            unit={card.unit}
            stale={!online}
            range={range}
            points={points}
            loading={!points && !failed}
          >
            {card.key === 'diskUsage' && disks.length > 1 && (
              <ul className="mt-2 grid gap-2">
                {disks.map((disk) => (
                  <li key={disk.path}>
                    <div className="flex flex-wrap justify-between gap-x-2 text-side">
                      <span className="break-all font-mono">{disk.path}</span>
                      <span className="tabular-nums text-mut">
                        {t('diskLine', { percent: Math.round(disk.usage), used: size(disk.used), total: size(disk.total) })}
                      </span>
                    </div>
                    <div aria-hidden className="mt-1 h-2 overflow-hidden rounded-full bg-up2">
                      <div className="h-full rounded-full bg-lo" style={{ width: `${Math.min(disk.usage, 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </UsageCard>
        ))}
      </div>
    </section>
  )
}
