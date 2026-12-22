'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { History, SearchX } from 'lucide-react'
import EmptyState from '@/components/ui/EmptyState'
import ListFooter from '@/components/ui/ListFooter'
import PageHeading from '@/components/ui/PageHeading'
import TextButton from '@/components/ui/TextButton'
import { useToast } from '@/components/ui/Toast'
import { usePaged } from '@/hooks/usePaged'
import { csvFileName, downloadCsv } from '@/lib/csv'
import { request } from '@/lib/request'
import type { AuditEntry, AuditPage } from '@/types/audit'
import AuditFilterBar from './AuditFilterBar'
import AuditList from './AuditList'
import AuditSkeleton from './AuditSkeleton'
import { collectEntries, detailsText, EXPORT_PAGE } from './audit-export'
import { apiQuery, isFiltered, NO_FILTERS, PAGE_SIZE } from './audit-query'
import { useAuditFilters } from './useAuditFilters'
import { useAuditText } from './useAuditText'

const load = (query: string, signal?: AbortSignal) => request<AuditPage>(`/api/audit-logs?${query}`, { signal })

export default function AuditLog() {
  const t = useTranslations('auditLogs')
  const toast = useToast()
  const describe = useAuditText()
  const { filters, update } = useAuditFilters()
  const [version, setVersion] = useState(0)
  const [exporting, setExporting] = useState(false)

  const key = apiQuery(filters, PAGE_SIZE)
  const list = usePaged<AuditEntry, number>(key, async (cursor, signal) => {
    const page = await load(apiQuery(filters, PAGE_SIZE, cursor), signal)
    return { items: page.entries, next: page.nextCursor, meta: page.total }
  }, version)

  const entries = list.stale ? [] : list.items
  const total = list.stale ? null : list.meta
  const filtered = isFiltered(filters)

  const exportCsv = async () => {
    setExporting(true)
    try {
      const data = await collectEntries((cursor) => load(apiQuery(filters, EXPORT_PAGE, cursor)))
      downloadCsv(csvFileName('audit-log', '', new Date()), [
        [t('csv.time'), t('csv.severity'), t('csv.action'), t('csv.entry'), t('csv.person'), t('csv.machine'), t('csv.details')],
        ...data.entries.map((entry) => [
          entry.createdAt,
          t(`severity.${entry.severity}`),
          entry.action,
          describe.plain(entry),
          entry.username ?? '',
          entry.machine?.hostname ?? '',
          detailsText(entry.details),
        ]),
      ])
      if (data.truncated) toast(t('export.truncated', { count: data.entries.length }), { tone: 'warn' })
    } catch (error) {
      console.error('Failed to export the audit log', error)
      toast(t('export.failed'), { tone: 'crit' })
    } finally {
      setExporting(false)
    }
  }

  const detail = total === null ? undefined : t(filtered ? 'matching' : 'total', { count: total })

  return (
    <div className="min-w-0">
      <PageHeading title={t('title')} detail={detail} />
      <AuditFilterBar
        filters={filters}
        onChange={update}
        onReload={() => setVersion((v) => v + 1)}
        onExport={() => void exportCsv()}
        reloading={list.loading && !list.stale}
        exporting={exporting}
        canExport={entries.length > 0}
      />
      {entries.length > 0 && <AuditList entries={entries} />}
      {list.stale && !list.failed && <AuditSkeleton />}
      {!list.stale && !list.loading && !list.failed && entries.length === 0 && (
        filtered ? (
          <EmptyState icon={SearchX} title={t('empty.filtered')}>
            <TextButton onClick={() => update(NO_FILTERS)}>{t('filter.reset')}</TextButton>
          </EmptyState>
        ) : (
          <EmptyState icon={History} title={t('empty.title')} text={t('empty.text')} />
        )
      )}
      {(!list.stale || list.failed) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {total !== null && entries.length > 0 && (
            <p className="text-side tabular-nums text-mut">{t('shown', { shown: entries.length, total })}</p>
          )}
          <ListFooter list={list} empty={entries.length === 0} />
        </div>
      )}
    </div>
  )
}
