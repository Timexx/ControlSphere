'use client'

import type { ReactNode } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import Skeleton from '@/components/ui/Skeleton'
import type { HistoricalMetric, UsageKey } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { SPARK_HEIGHT, SPARK_WIDTH, sparkPath } from './spark'
import { usageFact } from './usage-text'
import type { UsageRange } from './Usage'

interface Props {
  title: string
  usageKey: UsageKey
  value: string | null
  unit: string
  /** The machine is offline: the value is the last one it reported */
  stale: boolean
  range: UsageRange
  points: HistoricalMetric[] | null
  loading: boolean
  children?: ReactNode
}

export default function UsageCard({ title, usageKey, value, unit, stale, range, points, loading, children }: Props) {
  const t = useTranslations('machinePage.usage')
  const format = useFormatter()

  const sentence = () => {
    if (!points) return null
    const fact = usageFact(points, usageKey)
    switch (fact.kind) {
      case 'none':
        return t('tooFew')
      case 'full':
        return t('full', { value: fact.value })
      case 'forecast':
        return t('forecast', { threshold: fact.threshold, days: Math.max(1, Math.round(fact.hours / 24)) })
      case 'rising':
        return t('rising', { rise: fact.rise })
      case 'peak': {
        const date = new Date(fact.time)
        if (range === '24h') {
          return t('peakAt', { value: fact.value, time: format.dateTime(date, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) })
        }
        return t('peakOn', { value: fact.value, date: format.dateTime(date, { day: 'numeric', month: 'long' }) })
      }
    }
  }

  const values = points?.map((p) => ({ time: Date.parse(p.timestamp), value: p[usageKey] })) ?? []
  // CPU curves are mostly flat near zero, so they get a lower ceiling
  const ceiling = usageKey === 'cpuUsage' ? Math.max(40, ...values.map((v) => v.value)) : 100
  const path = sparkPath(values, ceiling)

  return (
    <section className="grid grid-cols-[142px_minmax(0,1fr)] items-center gap-x-3 rounded-[18px] bg-up p-4 shadow-[inset_0_1px_0_var(--edge)] page-md:block page-md:rounded-card">
      <div className="min-w-0">
        <h3 className="text-body font-medium page-md:text-section">{title}</h3>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={cn('text-[36px] font-light leading-none tabular-nums page-lg:text-[46px]', stale && 'text-mut')}>
            {value ?? t('unknown')}
          </span>
          {value !== null && <span className="text-side text-mut">{unit}</span>}
        </p>
        {stale && value !== null && <p className="text-side text-mut">{t('lastKnown')}</p>}
      </div>
      <div className="min-w-0">
        {loading ? (
          <Skeleton className="h-[46px] page-md:my-2.5 page-md:h-16" />
        ) : (
          <svg
            viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
            preserveAspectRatio="none"
            aria-hidden
            className="block h-[46px] w-full overflow-visible page-md:my-2.5 page-md:h-16"
          >
            {path && (
              <>
                <path d={`${path}L${SPARK_WIDTH} ${SPARK_HEIGHT}L0 ${SPARK_HEIGHT}Z`} fill="var(--lo)" fillOpacity={0.14} />
                <path d={path} fill="none" stroke="var(--lo)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
        )}
      </div>
      <div className="col-span-2 mt-2 page-md:mt-0">
        <p className="text-side text-mut">{sentence()}</p>
        {children}
      </div>
    </section>
  )
}
