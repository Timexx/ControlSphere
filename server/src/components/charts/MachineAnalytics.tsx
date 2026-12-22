'use client'

import { memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { formatDistanceToNow } from 'date-fns'
import { de, enUS } from 'date-fns/locale'
import { Activity, Cpu, LineChart as LineChartIcon, MemoryStick, RefreshCw, Sigma, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  calculateWeightedRegression,
  calculateExpRegression,
  calculateSMA,
  calculateBollinger,
  calculateWindowedRoC,
  calculatePercentile,
  forecastThreshold,
  computeSMAWindow,
  calculateHealthScore,
  confidenceLabel,
  describeTrend,
  meanUsage,
  type ConfidenceLabel,
  type HistoricalMetric,
} from '@/lib/analytics'
import UsageChart from './UsageChart'

const RANGES = ['24h', '7d', '30d', '90d', '1y'] as const
const HORIZON_CAP_HOURS = 24 * 365 * 5
const NO_POINTS: HistoricalMetric[] = []

type RangeKey = (typeof RANGES)[number]
type Tone = 'ok' | 'warn' | 'info' | 'note' | 'muted'

interface Analytics {
  machineId: string
  points: HistoricalMetric[]
  bucketMinutes: number
  sampleCount: number
  rangeHours: number
}

function analyze(points: HistoricalMetric[], rangeHours: number) {
  const smoothingWindow = computeSMAWindow(rangeHours, points.length)
  const smaCpu = calculateSMA(points, 'cpuUsage', smoothingWindow)
  const smaRam = calculateSMA(points, 'ramUsage', smoothingWindow)
  const smaDisk = calculateSMA(points, 'diskUsage', smoothingWindow)
  const bollingerCpu = calculateBollinger(points, 'cpuUsage', smoothingWindow)
  const bollingerRam = calculateBollinger(points, 'ramUsage', smoothingWindow)
  const bollingerDisk = calculateBollinger(points, 'diskUsage', smoothingWindow)
  const chartData = points.map((point, index) => ({
    ...point,
    smaCpu: smaCpu[index],
    smaRam: smaRam[index],
    smaDisk: smaDisk[index],
    bbCpuUpper: bollingerCpu[index].upper,
    bbCpuLower: bollingerCpu[index].lower,
    bbRamUpper: bollingerRam[index].upper,
    bbRamLower: bollingerRam[index].lower,
    bbDiskUpper: bollingerDisk[index].upper,
    bbDiskLower: bollingerDisk[index].lower,
  }))

  return {
    smoothingWindow,
    chartData,
    forecastDisk: forecastThreshold(points, 'diskUsage', 100),
    forecastCpu: forecastThreshold(points, 'cpuUsage', 90),
    // Weighted regression (exponential decay) for CPU+RAM; log-transform for Disk
    regressionCpu: calculateWeightedRegression(points, 'cpuUsage'),
    regressionRam: calculateWeightedRegression(points, 'ramUsage'),
    regressionDisk: calculateExpRegression(points, 'diskUsage'),
    // Windowed regression is more stable than a 2-point difference
    trendCpu: describeTrend(calculateWindowedRoC(points, 'cpuUsage')),
    trendRam: describeTrend(calculateWindowedRoC(points, 'ramUsage')),
    trendDisk: describeTrend(calculateWindowedRoC(points, 'diskUsage')),
    avgCpu: meanUsage(points, 'cpuUsage'),
    avgRam: meanUsage(points, 'ramUsage'),
    avgDisk: meanUsage(points, 'diskUsage'),
    pctCpu: calculatePercentile(points, 'cpuUsage', 0.95),
    pctRam: calculatePercentile(points, 'ramUsage', 0.95),
    pctDisk: calculatePercentile(points, 'diskUsage', 0.95),
  }
}

function MachineAnalytics({ machineId }: { machineId: string }) {
  const t = useTranslations('machine')
  const tShared = useTranslations('shared')
  const locale = useLocale()
  const localeCode = locale === 'de' ? 'de-DE' : 'en-US'
  const dateLocale = locale === 'de' ? de : enUS
  const [selectedRange, setRange] = useState<RangeKey>('7d')
  const [reload, setReload] = useState(0)
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [selectedSeries, setSelectedSeries] = useState({ cpu: true, ram: true, disk: true })
  const [showSmoothing, setShowSmoothing] = useState(true)

  useEffect(() => {
    // Aborting keeps a late response of another range or machine from overwriting the current one
    const controller = new AbortController()
    const load = async () => {
      setLoading(true)
      setFailed(false)
      try {
        const res = await fetch(`/api/machines/${machineId}/analytics?range=${selectedRange}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body = await res.json()
        if (controller.signal.aborted) return
        setData({ ...body, machineId })
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('Failed to fetch analytics:', error)
        setFailed(true)
      }
      setLoading(false)
    }
    void load()
    return () => controller.abort()
  }, [machineId, selectedRange, reload])

  // Never show another machine's data while the new one loads
  const current = data?.machineId === machineId ? data : null
  const rangeHours = current?.rangeHours ?? 0
  const {
    smoothingWindow, chartData, forecastDisk, forecastCpu, regressionCpu, regressionRam, regressionDisk,
    trendCpu, trendRam, trendDisk, avgCpu, avgRam, avgDisk, pctCpu, pctRam, pctDisk,
  } = useMemo(() => analyze(current?.points ?? NO_POINTS, current?.rangeHours ?? 0), [current])

  const leakPerDayRam = (regressionRam?.slopePerHour || 0) * 24
  const provisioning = {
    cpu: describeProvisioning(pctCpu, t),
    ram: describeProvisioning(pctRam, t),
    disk: describeProvisioning(pctDisk, t),
  }
  const diskForecastFar = forecastDisk ? forecastDisk.hoursRemaining > HORIZON_CAP_HOURS : false
  const cpuForecastFar = forecastCpu ? forecastCpu.hoursRemaining > HORIZON_CAP_HOURS : false
  const healthScore = calculateHealthScore(pctCpu, pctRam, pctDisk)
  // R² confidence labels for forecast tiles
  const confCpu = regressionCpu ? confidenceLabel(regressionCpu.r2) : null
  const confRam = regressionRam ? confidenceLabel(regressionRam.r2) : null
  const confDisk = regressionDisk ? confidenceLabel(regressionDisk.r2) : null

  return (
    <div className="relative rounded-xl border border-slate-800 bg-[#0d141b] shadow-sm overflow-hidden">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between border-b border-slate-800 p-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.22em] text-cyan-200/70 font-mono">{t('analytics.eyebrow')}</p>
          <div className="flex items-center gap-2">
            <LineChartIcon className="h-5 w-5 text-cyan-300" />
            <h2 className="text-lg font-semibold text-white">{t('analytics.title')}</h2>
          </div>
          <p className="text-sm text-slate-400">
            {t('analytics.subtitle')}
          </p>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="inline-flex items-center gap-2 rounded-md bg-slate-900/80 px-3 py-1 text-xs text-slate-300 border border-slate-800">
              <Sigma className="h-4 w-4 text-cyan-300" />
              <span>{t('analytics.badge')}</span>
            </div>
            {healthScore !== null && (
              <div className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold border",
                healthScore >= 80 ? 'bg-red-500/10 border-red-500/40 text-red-200' :
                healthScore >= 60 ? 'bg-amber-500/10 border-amber-500/40 text-amber-200' :
                'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              )}>
                <Activity className="h-3.5 w-3.5" />
                <span>{t('analytics.healthScore.badge', { score: healthScore })}</span>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center justify-end whitespace-nowrap">
          {RANGES.map((range) => (
            <button
              key={range}
              onClick={() => setRange(range)}
              className={cn(
                "px-3 py-2 rounded-lg text-sm border transition-colors font-medium",
                range === selectedRange
                  ? "bg-cyan-600 text-white border-cyan-400/60 shadow-[0_0_18px_rgba(6,182,212,0.35)]"
                  : "bg-slate-900 text-slate-300 border-slate-700 hover:border-cyan-400/40 hover:text-white"
              )}
            >
              {range}
            </button>
          ))}
          <button
            onClick={() => setReload((n) => n + 1)}
            disabled={loading}
            className={cn(
              "px-3 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors",
              loading
                ? "bg-slate-900 text-slate-400 border border-slate-800 cursor-not-allowed"
                : "bg-slate-800 text-slate-100 border border-slate-700 hover:border-cyan-400/50 hover:text-white"
            )}
          >
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span>{loading ? t('analytics.loading') : t('analytics.refresh')}</span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {failed && (
          <div className="p-3 rounded-lg border border-red-400/40 bg-red-500/10 text-red-100 text-sm">
            {t('analytics.error')}
          </div>
        )}

        {loading && !current ? (
          <div className="flex items-center justify-center py-12 text-slate-400 gap-2">
            <div className="h-4 w-4 border-b-2 border-cyan-300 rounded-full animate-spin" />
            <span className="text-sm">{t('analytics.processing')}</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <ForecastStat
                title={t('analytics.tiles.disk.title')}
                tone={forecastDisk && !diskForecastFar ? (forecastDisk.insufficientData ? 'note' : 'warn') : provisioning.disk.tone}
                accent="disk"
                icon={<TrendingUp className="h-4 w-4" />}
                confidence={confDisk}
                value={
                  forecastDisk && !diskForecastFar
                    ? t('analytics.tiles.disk.fullIn', { time: formatHours(forecastDisk.hoursRemaining, t) })
                    : t('analytics.tiles.disk.noLimit')
                }
                detail={
                  forecastDisk && !diskForecastFar
                    ? (forecastDisk.insufficientData
                      ? t('analytics.tiles.insufficientData')
                      : t('analytics.tiles.disk.eta', { time: formatDistanceToNow(forecastDisk.eta, { addSuffix: true, locale: dateLocale }) }))
                    : t('analytics.tiles.disk.trend', { trend: formatSlopePerDay(regressionDisk?.slopePerHour || 0, t) })
                }
              />
              <ForecastStat
                title={t('analytics.tiles.ramLeak.title')}
                tone={leakPerDayRam > 0.2 ? 'warn' : leakPerDayRam > 0.05 ? 'note' : 'ok'}
                accent="ram"
                icon={<MemoryStick className="h-4 w-4" />}
                confidence={confRam}
                value={formatSlopePerDay(regressionRam?.slopePerHour || 0, t)}
                detail={pctRam ? loadSummary(pctRam, t) : t('analytics.tiles.ramLeak.noData')}
              />
              <ForecastStat
                title={t('analytics.tiles.cpu.title')}
                tone={pctCpu && pctCpu > 90 ? 'warn' : 'ok'}
                accent="cpu"
                icon={<Cpu className="h-4 w-4" />}
                confidence={confCpu}
                value={
                  forecastCpu && !cpuForecastFar
                    ? t('analytics.tiles.cpu.ninetyIn', { time: formatHours(forecastCpu.hoursRemaining, t) })
                    : t('analytics.tiles.cpu.headroom')
                }
                detail={
                  forecastCpu && !cpuForecastFar
                    ? (forecastCpu.insufficientData
                      ? t('analytics.tiles.insufficientData')
                      : t('analytics.tiles.cpu.eta', { time: formatDistanceToNow(forecastCpu.eta, { addSuffix: true, locale: dateLocale }) }))
                    : pctCpu
                      ? loadSummary(pctCpu, t)
                      : t('analytics.tiles.cpu.stable')
                }
              />
              <ForecastStat
                title={t('analytics.tiles.dynamics.title')}
                tone="info"
                icon={<Activity className="h-4 w-4" />}
                value={t('analytics.tiles.dynamics.cpuLine', {
                  arrow: t(`analytics.tiles.trend.${trendCpu}`),
                  avg: avgCpu?.toFixed(1) ?? '—',
                })}
                detail={[
                  t('analytics.tiles.dynamics.ramLine', {
                    arrow: t(`analytics.tiles.trend.${trendRam}`),
                    avg: avgRam?.toFixed(1) ?? '—',
                  }),
                  t('analytics.tiles.dynamics.diskLine', {
                    arrow: t(`analytics.tiles.trend.${trendDisk}`),
                    avg: avgDisk?.toFixed(1) ?? '—',
                  }),
                ].join(' · ')}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 items-center">
                <SeriesToggle
                  active={selectedSeries.cpu}
                  color="from-cyan-400 to-cyan-600"
                  label={t('analytics.series.cpu')}
                  onClick={() => setSelectedSeries((prev) => ({ ...prev, cpu: !prev.cpu }))}
                />
                <SeriesToggle
                  active={selectedSeries.ram}
                  color="from-purple-400 to-fuchsia-600"
                  label={t('analytics.series.ram')}
                  onClick={() => setSelectedSeries((prev) => ({ ...prev, ram: !prev.ram }))}
                />
                <SeriesToggle
                  active={selectedSeries.disk}
                  color="from-amber-400 to-orange-600"
                  label={t('analytics.series.disk')}
                  onClick={() => setSelectedSeries((prev) => ({ ...prev, disk: !prev.disk }))}
                />
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="form-checkbox rounded border-slate-700 bg-slate-900"
                    checked={showSmoothing}
                    onChange={(e) => setShowSmoothing(e.target.checked)}
                  />
                  <span>{t('analytics.smoothing', { window: smoothingWindow })}</span>
                </label>
                {current && (
                  <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                    {t('analytics.downsample', {
                      interval: formatInterval(current.bucketMinutes, locale),
                      samples: current.sampleCount.toLocaleString(localeCode),
                    })}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 w-full md:w-auto">
                {t('analytics.smoothingHint')}
              </p>
            </div>

            <div
              aria-busy={loading}
              className={cn("h-[360px] rounded-lg border border-slate-800 bg-[#0f161d] p-3 transition-opacity", loading && "opacity-60")}
            >
              {chartData.length > 1 ? (
                <UsageChart data={chartData} series={selectedSeries} showSmoothing={showSmoothing} rangeHours={rangeHours} />
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500 text-sm">
                  {t('analytics.tooFew')}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <UtilizationTile
                label={t('analytics.tiles.provision.cpu')}
                status={provisioning.cpu.label}
                tone={provisioning.cpu.tone}
                detail={pctCpu === null ? tShared('noData') : loadSummary(pctCpu, t)}
              />
              <UtilizationTile
                label={t('analytics.tiles.provision.ram')}
                status={provisioning.ram.label}
                tone={provisioning.ram.tone}
                detail={
                  pctRam
                    ? `${loadSummary(pctRam, t)}${leakPerDayRam > 0.1 ? ` | ${t('analytics.tiles.provision.leak')}` : ''}`
                    : tShared('noData')
                }
              />
              <UtilizationTile
                label={t('analytics.tiles.provision.disk')}
                status={forecastDisk && !diskForecastFar ? t('analytics.tiles.disk.fillTrend') : provisioning.disk.label}
                tone={forecastDisk && !diskForecastFar ? 'warn' : provisioning.disk.tone}
                detail={
                  forecastDisk && !diskForecastFar
                    ? t('analytics.tiles.disk.fullAt', { time: formatDistanceToNow(forecastDisk.eta, { addSuffix: true, locale: dateLocale }) })
                    : pctDisk
                      ? `${loadSummary(pctDisk, t)} · ${t('analytics.tiles.disk.trendLabel', { trend: formatSlopePerDay(regressionDisk?.slopePerHour || 0, t) })}`
                      : tShared('noData')
                }
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default memo(MachineAnalytics)

type Translate = ReturnType<typeof useTranslations>

function formatSlopePerDay(slopePerHour: number, t: Translate) {
  const perDay = slopePerHour * 24
  if (Number.isNaN(perDay)) return '-'
  if (Math.abs(perDay) < 0.01) return t('analytics.trend.flat')
  return `${perDay > 0 ? '+' : ''}${perDay.toFixed(2)}${t('analytics.trend.perDay')}`
}

function describeProvisioning(percentile: number | null, t: Translate): { label: string; tone: Tone } {
  if (percentile === null || Number.isNaN(percentile)) return { label: t('analytics.statuses.noData'), tone: 'muted' }
  if (percentile >= 90) return { label: t('analytics.statuses.underprovisioned'), tone: 'warn' }
  if (percentile <= 10) return { label: t('analytics.statuses.overprovisioned'), tone: 'info' }
  return { label: t('analytics.statuses.balanced'), tone: 'ok' }
}

function loadSummary(percentile: number, t: Translate) {
  const headroom = Math.max(0, 100 - percentile).toFixed(1)
  const peak = percentile.toFixed(1)
  if (percentile >= 90) return t('analytics.load.high', { peak, headroom })
  if (percentile <= 10) return t('analytics.load.low', { peak, unused: headroom })
  return t('analytics.load.balanced', { peak, headroom })
}

function formatHours(hours: number, t: Translate) {
  if (!isFinite(hours)) return '-'
  const days = hours / 24
  const years = days / 365
  if (years >= 10) return t('analytics.time.decadeOrMore')
  if (years >= 1) return t('analytics.time.years', { value: years.toFixed(1) })
  if (days >= 2) return t('analytics.time.days', { value: days.toFixed(1) })
  if (hours >= 1) return t('analytics.time.hours', { value: hours.toFixed(1) })
  return t('analytics.time.minutes', { value: Math.round(hours * 60) })
}

function formatInterval(minutes: number, locale: string) {
  const german = locale === 'de'
  if (minutes < 60) return `${minutes} ${german ? 'Min' : 'min'}`
  if (minutes < 1440) return `${Math.round(minutes / 60)} ${german ? 'Std' : 'h'}`
  const days = Math.round(minutes / 1440)
  return `${days} ${german ? (days === 1 ? 'Tag' : 'Tage') : (days === 1 ? 'day' : 'days')}`
}

function ForecastStat({
  title,
  value,
  detail,
  tone,
  icon,
  accent = 'neutral',
  confidence,
}: {
  title: string
  value: string
  detail: string
  tone: Tone
  icon: ReactNode
  accent?: 'cpu' | 'ram' | 'disk' | 'neutral'
  confidence?: ConfidenceLabel | null
}) {
  const accentClasses: Record<typeof accent, string> = {
    cpu: 'border-cyan-400/60 bg-cyan-500/5 text-cyan-50',
    ram: 'border-purple-400/60 bg-purple-500/5 text-purple-50',
    disk: 'border-amber-400/60 bg-amber-500/5 text-amber-50',
    neutral: 'border-slate-700 bg-slate-900/70 text-slate-100',
  }

  const toneClasses: Record<Tone, string> = {
    ok: '',
    warn: 'ring-1 ring-amber-400/70 shadow-[0_0_14px_rgba(251,191,36,0.25)]',
    info: 'ring-1 ring-cyan-400/50',
    note: 'ring-1 ring-blue-400/50',
    muted: '',
  }

  const confColor: Record<ConfidenceLabel, string> = {
    high: 'bg-emerald-500',
    medium: 'bg-amber-400',
    low: 'bg-slate-600',
  }
  const confWidth: Record<ConfidenceLabel, string> = {
    high: 'w-full',
    medium: 'w-1/2',
    low: 'w-1/4',
  }

  return (
    <div className={cn("rounded-lg border p-4 transition-colors", accentClasses[accent], toneClasses[tone])}>
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg border border-white/10 bg-black/10 flex items-center justify-center">
          {icon}
        </div>
        <div className="space-y-1 flex-1 min-w-0">
          <p className="text-xs uppercase tracking-[0.18em] text-white/70 font-mono">{title}</p>
          <p className="text-base font-semibold text-white leading-snug break-words">{value}</p>
          <p className="text-sm text-white/70 leading-snug">{detail}</p>
        </div>
      </div>
      {confidence && (
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-mono text-white/40 uppercase tracking-widest">R²</span>
            <span className={cn(
              "text-[10px] font-mono uppercase tracking-wider",
              confidence === 'high' ? 'text-emerald-400' : confidence === 'medium' ? 'text-amber-400' : 'text-slate-500'
            )}>{confidence}</span>
          </div>
          <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
            <div className={cn("h-full rounded-full transition-all duration-500", confColor[confidence], confWidth[confidence])} />
          </div>
        </div>
      )}
    </div>
  )
}

function SeriesToggle({
  active,
  label,
  color,
  onClick,
}: {
  active: boolean
  label: string
  color: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border transition-all",
        active
          ? "border-cyan-500/50 bg-cyan-500/10 text-white shadow-[0_0_14px_rgba(34,211,238,0.25)]"
          : "border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400/40 hover:text-white"
      )}
    >
      <span className={cn("h-2.5 w-2.5 rounded-full bg-gradient-to-r", color)} />
      <span>{label}</span>
    </button>
  )
}

function UtilizationTile({
  label,
  status,
  detail,
  tone,
}: {
  label: string
  status: string
  detail: string
  tone: Tone
}) {
  const toneClasses: Record<Tone, string> = {
    ok: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-100',
    warn: 'border-amber-500/30 bg-amber-500/10 text-amber-100',
    info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100',
    note: 'border-blue-500/30 bg-blue-500/10 text-blue-100',
    muted: 'border-slate-700 bg-slate-900/70 text-slate-200',
  }

  return (
    <div className={cn("p-4 rounded-lg border", toneClasses[tone])}>
      <p className="text-xs uppercase tracking-[0.18em] font-mono text-white/80">{label}</p>
      <p className="text-lg font-semibold text-white mt-1">{status}</p>
      <p className="text-sm text-white/70 mt-1">{detail}</p>
    </div>
  )
}
