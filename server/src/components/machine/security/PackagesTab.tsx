'use client'

import { useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Download, PackageCheck, PackageSearch } from 'lucide-react'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import RowList from '@/components/ui/RowList'
import Segmented from '@/components/ui/Segmented'
import TextField from '@/components/ui/TextField'
import { useToast } from '@/components/ui/Toast'
import { request } from './api'
import { csvFileName, toCsv } from './csv'
import ListFooter from './ListFooter'
import PackageRow, { type InstalledPackage } from './PackageRow'
import { usePaged } from './usePaged'
import type { UpdateTarget } from '../useMachineCommands'

const PAGE_SIZE = 50
const SEARCH_DELAY_MS = 300

type Filter = 'all' | 'updates'

interface PackageResponse {
  packages: InstalledPackage[]
  pagination: { page: number; pageSize: number; total: number }
  counts: { total: number; updateAvailable: number; securityUpdates: number }
}

type Meta = { total: number; counts: PackageResponse['counts'] }

type Props = {
  machineId: string
  hostname: string
  version: number
  canInstall: boolean
  disabled: boolean
  onInstall(target: UpdateTarget): void
}

export default function PackagesTab({ machineId, hostname, version, canInstall, disabled, onInstall }: Props) {
  const t = useTranslations('machineSecurity.packages')
  const format = useFormatter()
  const toast = useToast()
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input])

  const query = new URLSearchParams({ pageSize: String(PAGE_SIZE) })
  if (search) query.set('q', search)
  if (filter === 'updates') query.set('status', 'security_update,update_available')
  const url = `/api/vms/${machineId}/packages?${query}`

  const list = usePaged<InstalledPackage, Meta>(url, async (cursor, signal) => {
    const page = Number(cursor ?? '1')
    const data = await request<PackageResponse>(`${url}&page=${page}`, { signal })
    return {
      items: data.packages,
      next: page * PAGE_SIZE < data.pagination.total ? String(page + 1) : null,
      meta: { total: data.pagination.total, counts: data.counts },
    }
  }, version)

  const counts = list.meta?.counts
  const updates = counts ? counts.updateAvailable + counts.securityUpdates : 0

  const exportCsv = async () => {
    setExporting(true)
    try {
      const data = await request<PackageResponse>(`/api/vms/${machineId}/packages?all=true`)
      const csv = toCsv([
        [t('csv.name'), t('csv.version'), t('csv.status'), t('csv.manager')],
        ...data.packages.map((p) => [p.name, p.version, p.status, p.manager ?? '']),
      ])
      const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = href
      anchor.download = csvFileName(hostname, new Date())
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
      if (data.packages.length < data.pagination.total) {
        toast(t('csv.truncated', { count: data.packages.length }), { tone: 'warn' })
      }
    } catch (error) {
      console.error('Failed to export packages', error)
      toast(t('csv.failed'), { tone: 'crit' })
    } finally {
      setExporting(false)
    }
  }

  if (counts && counts.total === 0) {
    return <EmptyState icon={PackageSearch} title={t('unknown')} text={t('unknownText')} />
  }

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <TextField
          type="search"
          label={t('search')}
          hideLabel
          placeholder={t('search')}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
          maxLength={100}
          className="flex-[1_1_200px]"
        />
        {(updates > 0 || filter === 'updates') && (
          <Segmented<Filter>
            label={t('filter.label')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('filter.all') },
              { value: 'updates', label: `${t('filter.updates')} ${format.number(updates)}` },
            ]}
          />
        )}
        {canInstall && filter === 'updates' && updates > 0 && (
          <Button icon={PackageCheck} disabled={disabled} onClick={() => onInstall('all')} className="flex-1 min-[600px]:flex-none">
            {t('installAll', { count: updates })}
          </Button>
        )}
        <Button icon={Download} busy={exporting} onClick={() => void exportCsv()} className="flex-1 min-[600px]:flex-none">
          CSV
        </Button>
      </div>

      {list.items.length > 0 && (
        <RowList>
          {list.items.map((item) => <PackageRow
              key={item.id}
              item={item}
              disabled={disabled}
              onInstall={canInstall ? () => onInstall({ id: item.id, name: item.name }) : null}
            />)}
        </RowList>
      )}
      {!list.loading && !list.failed && list.items.length === 0 && (
        <p className="pb-1 pt-3.5 text-mut">{search ? t('noMatch') : t('noUpdates')}</p>
      )}
      {list.meta && list.items.length > 0 && (
        <p className="pt-3 text-side tabular-nums text-mut">{t('shown', { shown: list.items.length, total: list.meta.total })}</p>
      )}
      <ListFooter list={list} empty={list.items.length === 0} />
    </div>
  )
}
