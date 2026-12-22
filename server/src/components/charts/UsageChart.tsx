'use client'

import { useLocale, useTranslations } from 'next-intl'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  Brush,
  ReferenceLine
} from 'recharts'

export default function UsageChart({
  data,
  series,
  showSmoothing,
  rangeHours,
}: {
  data: object[]
  series: { cpu: boolean; ram: boolean; disk: boolean }
  showSmoothing: boolean
  rangeHours: number
}) {
  const t = useTranslations('machine')
  const localeCode = useLocale() === 'de' ? 'de-DE' : 'en-US'

  return (
    <ResponsiveContainer width={undefined} height={undefined}>
      <LineChart data={data} margin={{ left: 12, right: 12, top: 10, bottom: 10 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
        <XAxis
          dataKey="timestamp"
          stroke="#94a3b8"
          tickFormatter={(value) => formatTickLabel(value, rangeHours, localeCode)}
          minTickGap={24}
        />
        <YAxis stroke="#94a3b8" domain={[0, 110]} tickFormatter={(value) => `${value}%`} />
        <Tooltip
          contentStyle={{ backgroundColor: '#0b1223', borderColor: '#1f2937', borderWidth: 1 }}
          labelFormatter={(value) => formatTimestampLabel(value, localeCode)}
          formatter={(value: any, name) => {
            if (value === null || value === undefined || Number.isNaN(Number(value))) {
              return ['—', name]
            }
            return [`${Number(value).toFixed(2)}%`, name]
          }}
        />
        <Legend />
        <ReferenceLine y={100} stroke="#f87171" strokeDasharray="4 4" />
        <ReferenceLine y={90} stroke="#fbbf24" strokeDasharray="4 4" />
        {series.cpu && (
          <Line
            type="monotone"
            dataKey="cpuUsage"
            stroke="#22d3ee"
            strokeWidth={2}
            dot={false}
            name={t('analytics.series.cpu')}
          />
        )}
        {series.ram && (
          <Line
            type="monotone"
            dataKey="ramUsage"
            stroke="#a855f7"
            strokeWidth={2}
            dot={false}
            name={t('analytics.series.ram')}
          />
        )}
        {series.disk && (
          <Line
            type="monotone"
            dataKey="diskUsage"
            stroke="#f59e0b"
            strokeWidth={2}
            dot={false}
            name={t('analytics.series.disk')}
          />
        )}
        {showSmoothing && series.cpu && (
          <Line
            type="monotone"
            dataKey="smaCpu"
            stroke="#67e8f9"
            strokeWidth={1.5}
            strokeDasharray="5 5"
            dot={false}
            name={`${t('analytics.series.cpu')} SMA`}
            isAnimationActive={false}
          />
        )}
        {showSmoothing && series.ram && (
          <Line
            type="monotone"
            dataKey="smaRam"
            stroke="#c084fc"
            strokeWidth={1.5}
            strokeDasharray="5 5"
            dot={false}
            name={`${t('analytics.series.ram')} SMA`}
            isAnimationActive={false}
          />
        )}
        {showSmoothing && series.disk && (
          <Line
            type="monotone"
            dataKey="smaDisk"
            stroke="#fbbf24"
            strokeWidth={1.5}
            strokeDasharray="5 5"
            dot={false}
            name={`${t('analytics.series.disk')} SMA`}
            isAnimationActive={false}
          />
        )}
        {/* Bollinger bands (±2σ) — shown alongside SMA */}
        {showSmoothing && series.cpu && (
          <>
            <Line type="monotone" dataKey="bbCpuUpper" stroke="#22d3ee" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
            <Line type="monotone" dataKey="bbCpuLower" stroke="#22d3ee" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
          </>
        )}
        {showSmoothing && series.ram && (
          <>
            <Line type="monotone" dataKey="bbRamUpper" stroke="#a855f7" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
            <Line type="monotone" dataKey="bbRamLower" stroke="#a855f7" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
          </>
        )}
        {showSmoothing && series.disk && (
          <>
            <Line type="monotone" dataKey="bbDiskUpper" stroke="#f59e0b" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
            <Line type="monotone" dataKey="bbDiskLower" stroke="#f59e0b" strokeWidth={1} strokeOpacity={0.3} strokeDasharray="2 5" dot={false} legendType="none" isAnimationActive={false} />
          </>
        )}
        <Brush
          dataKey="timestamp"
          height={28}
          travellerWidth={12}
          stroke="#22d3ee"
          tickFormatter={(value) => formatTickLabel(value, rangeHours, localeCode)}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

function formatTickLabel(value: string | number, rangeHours: number, localeCode: string) {
  const date = new Date(value)
  if (rangeHours <= 30) {
    return date.toLocaleTimeString(localeCode, { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString(localeCode, { month: 'short', day: 'numeric' })
}

function formatTimestampLabel(value: string | number, localeCode: string) {
  const date = new Date(value)
  return `${date.toLocaleDateString(localeCode, { month: 'short', day: 'numeric' })} ${date.toLocaleTimeString(localeCode, { hour: '2-digit', minute: '2-digit' })}`
}
