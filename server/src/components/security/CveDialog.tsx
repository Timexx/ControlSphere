'use client'

import { useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { ExternalLink } from 'lucide-react'
import { severityLevel, severityText } from '@/components/machine/security/severity'
import Dialog from '@/components/ui/Dialog'
import ListFooter from '@/components/ui/ListFooter'
import RowList from '@/components/ui/RowList'
import Select from '@/components/ui/Select'
import TextField from '@/components/ui/TextField'
import { usePaged } from '@/hooks/usePaged'
import { request } from '@/lib/request'
import { cn } from '@/lib/utils'
import { cveLink, cveListUrl, SEVERITIES, type SeverityFilter } from './cve-query'

const SEARCH_DELAY_MS = 300

interface CveItem {
  id: string
  severity: string
  score: number | null
  publishedAt: string | null
  description: string | null
  machines: number
  fixable: boolean
}

type Props = { open: boolean; onClose(): void; version: number }

export default function CveDialog({ open, onClose, version }: Props) {
  const t = useTranslations('security.list')
  return (
    <Dialog open={open} onClose={onClose} title={t('title')} description={t('description')} wide>
      {/* Mounted only while open, so nothing is loaded before */}
      <CveList version={version} />
    </Dialog>
  )
}

function CveList({ version }: { version: number }) {
  const t = useTranslations('security.list')
  const tSeverity = useTranslations('security.severity')
  const format = useFormatter()
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState<SeverityFilter>('all')

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input])

  const url = cveListUrl(search, severity)
  const list = usePaged<CveItem, number>(url, async (cursor, signal) => {
    const data = await request<{ items: CveItem[]; nextCursor: string | null; total: number }>(
      cveListUrl(search, severity, cursor),
      { signal },
    )
    return { items: data.items, next: data.nextCursor, meta: data.total }
  }, version)

  const items = list.stale ? [] : list.items

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap gap-2">
        <TextField
          type="search"
          label={t('search')}
          hideLabel
          placeholder={t('search')}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
          maxLength={100}
          className="flex-[1_1_220px]"
        />
        <Select
          label={t('severity')}
          hideLabel
          value={severity}
          onChange={(event) => setSeverity(event.target.value as SeverityFilter)}
          options={[
            { value: 'all', label: t('allSeverities') },
            ...SEVERITIES.map((level) => ({ value: level, label: tSeverity(level) })),
          ]}
          className="flex-[0_1_180px]"
        />
      </div>

      {items.length > 0 && (
        <>
          <p role="status" className="text-side tabular-nums text-mut">
            {t('shown', { shown: items.length, total: list.meta ?? items.length })}
          </p>
          <RowList>
            {items.map((item) => {
              const level = severityLevel(item.severity)
              return (
                <div key={item.id} className="grid min-w-0 gap-1 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3.5">
                    <a
                      href={cveLink(item.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 font-mono text-code underline decoration-mut underline-offset-[3px] [overflow-wrap:anywhere] min-[600px]:min-h-[24px]"
                    >
                      {item.id}
                      <ExternalLink size={14} className="flex-none text-mut" aria-hidden />
                    </a>
                    <span className={cn('text-[14px] tabular-nums', severityText[level])}>
                      {item.score !== null
                        && `${format.number(item.score, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} `}
                      {tSeverity(level)}
                    </span>
                  </div>
                  <p className="flex flex-wrap gap-x-3.5 text-side text-mut">
                    <span>{t('machines', { count: item.machines })}</span>
                    <span>{t(item.fixable ? 'fixable' : 'notFixable')}</span>
                    {item.publishedAt && (
                      <span>{t('published', { date: format.dateTime(new Date(item.publishedAt), { dateStyle: 'medium' }) })}</span>
                    )}
                  </p>
                  {item.description && (
                    <p lang="en" className="line-clamp-3 text-side text-mut [overflow-wrap:anywhere]">{item.description}</p>
                  )}
                </div>
              )
            })}
          </RowList>
        </>
      )}
      {!list.loading && !list.failed && items.length === 0 && (
        <p className="text-mut">{search || severity !== 'all' ? t('noMatch') : t('empty')}</p>
      )}
      <ListFooter list={list} empty={items.length === 0} />
    </div>
  )
}
