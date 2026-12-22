'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Download, RefreshCw } from 'lucide-react'
import Button from '@/components/ui/Button'
import Segmented from '@/components/ui/Segmented'
import Select from '@/components/ui/Select'
import TextButton from '@/components/ui/TextButton'
import TextField from '@/components/ui/TextField'
import { AUDIT_AREAS, AUDIT_SEVERITIES } from '@/types/audit'
import { isFiltered, NO_FILTERS, type AuditFilters } from './audit-query'

const SEARCH_DELAY_MS = 300

type Props = {
  filters: AuditFilters
  onChange(patch: Partial<AuditFilters>): void
  onReload(): void
  onExport(): void
  reloading: boolean
  exporting: boolean
  canExport: boolean
}

export default function AuditFilterBar({ filters, onChange, onReload, onExport, reloading, exporting, canExport }: Props) {
  const t = useTranslations('auditLogs')
  const [input, setInput] = useState(filters.q)

  useEffect(() => {
    setInput((current) => (current.trim() === filters.q ? current : filters.q))
  }, [filters.q])

  useEffect(() => {
    const timer = setTimeout(() => onChange({ q: input.trim() }), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input, onChange])

  return (
    <div className="mb-4 grid gap-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <TextField
          type="search"
          label={t('filter.search')}
          hideLabel
          placeholder={t('filter.searchPlaceholder')}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
          maxLength={100}
          className="flex-[1_1_220px] page-md:max-w-[380px] [&_input]:bg-up"
        />
        <div className="max-w-full page-md:ml-auto">
          <Segmented<AuditFilters['area']>
            label={t('filter.area')}
            value={filters.area}
            onChange={(area) => onChange({ area })}
            options={(['all', ...AUDIT_AREAS] as const).map((area) => ({ value: area, label: t(`areas.${area}`) }))}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 items-end gap-2.5 page-md:flex page-md:flex-wrap">
        <Select
          label={t('filter.severity')}
          value={filters.severity}
          onChange={(event) => onChange({ severity: AUDIT_SEVERITIES.find((s) => s === event.target.value) ?? 'all' })}
          options={(['all', ...AUDIT_SEVERITIES] as const).map((s) => ({ value: s, label: t(`severity.${s}`) }))}
          className="col-span-2 [&_select]:bg-up"
        />
        <TextField
          type="date"
          label={t('filter.from')}
          value={filters.from}
          max={filters.to || undefined}
          onChange={(event) => onChange({ from: event.target.value })}
          className="[&_input]:bg-up"
        />
        <TextField
          type="date"
          label={t('filter.to')}
          value={filters.to}
          min={filters.from || undefined}
          onChange={(event) => onChange({ to: event.target.value })}
          className="[&_input]:bg-up"
        />
        <div className="col-span-2 flex flex-wrap items-center gap-2 page-md:ml-auto">
          {isFiltered(filters) && (
            <TextButton
              onClick={() => {
                setInput('')
                onChange(NO_FILTERS)
              }}
            >
              {t('filter.reset')}
            </TextButton>
          )}
          <Button icon={RefreshCw} busy={reloading} onClick={onReload} className="flex-1 page-md:flex-none">
            {t('reload')}
          </Button>
          <Button icon={Download} busy={exporting} disabled={!canExport} onClick={onExport} className="flex-1 page-md:flex-none">
            {t('export.button')}
          </Button>
        </div>
      </div>
    </div>
  )
}
