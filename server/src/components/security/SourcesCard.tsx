'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { useSourceName } from '@/components/machine/security/source-name'
import { defaultVulnFilter, type VulnFilter } from '@/components/machine/security/tab-state'
import { ButtonLink } from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Disclosure from '@/components/ui/Disclosure'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Segmented from '@/components/ui/Segmented'
import SeverityBar from '@/components/ui/SeverityBar'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'
import type { SecuritySources } from '@/types/overview'
import { machineHref, sourceRows, type SecurityMachine } from './situation'

const STEP = 8

type Props = {
  found: SecuritySources | null
  failed: boolean
  onRetry(): void
  machines: SecurityMachine[]
  canWrite: boolean
}

export default function SourcesCard({ found, failed, onRetry, machines, canWrite }: Props) {
  const t = useTranslations('security.sources')
  const sourceName = useSourceName()
  const format = useFormatter()
  const [filter, setFilter] = useState<VulnFilter | null>(null)
  const [open, setOpen] = useState<string[]>([])
  const [shown, setShown] = useState(STEP)

  const active = filter ?? defaultVulnFilter(found?.sources ?? [])
  const rows = found ? sourceRows(found.sources, active) : []
  const max = Math.max(1, ...rows.map((row) => row.critical + row.high + row.rest))
  const names = new Map(machines.map((machine) => [machine.machineId, machine.hostname]))
  const nameOf = (id: string) => names.get(id) ?? t('unknownMachine')
  const readable = (found?.sources ?? []).map((source) => sourceName(source.name))

  const toggle = (name: string) =>
    setOpen((open) => (open.includes(name) ? open.filter((n) => n !== name) : [...open, name]))

  return (
    <Card
      title={t('title')}
      aside={found && found.sources.length > 0 && (
        <Segmented<VulnFilter>
          label={t('filter.label')}
          value={active}
          onChange={(value) => {
            setFilter(value)
            setShown(STEP)
          }}
          options={[
            { value: 'critical', label: t('filter.critical') },
            { value: 'high', label: t('filter.high') },
            { value: 'all', label: t('filter.all') },
          ]}
        />
      )}
    >
      {failed && <ErrorState text={t('failed')} onRetry={onRetry} />}
      {!found && !failed && (
        <div className="grid gap-2 py-2">
          <Skeleton className="w-3/4" />
          <Skeleton className="w-1/2" />
          <span role="status" className="sr-only">{t('loading')}</span>
        </div>
      )}
      {found && rows.length === 0 && (
        <p className="text-mut">{found.sources.length === 0 ? t('none') : t('noneWithSeverity')}</p>
      )}
      {rows.length > 0 && (
        <>
          <RowList>
            {rows.slice(0, shown).map(({ source, critical, high, rest }) => {
              const label = sourceName(source.name)
              const ambiguous = readable.filter((other) => other === label).length > 1
              return (
                <Disclosure
                  key={source.name}
                  head={
                    <b className="min-w-0 font-medium [overflow-wrap:anywhere]">
                      {label}
                      {ambiguous && <span className="ml-2 font-mono text-code text-mut">{source.name}</span>}
                    </b>
                  }
                  aside={
                    <span className="flex flex-wrap justify-end gap-x-2">
                      {critical > 0 && <span className="text-crit">{t('critical', { count: critical })}</span>}
                      {high > 0 && <span className="text-warn">{t('high', { count: high })}</span>}
                      {rest > 0 && <span className="text-mut">{t('other', { count: rest })}</span>}
                    </span>
                  }
                  below={
                    <span className="grid gap-1.5">
                      <span className="text-side text-mut [overflow-wrap:anywhere]">
                        {source.machineIds.map(nameOf).join(', ')}
                      </span>
                      <SeverityBar critical={critical} high={high} rest={rest} max={max} />
                    </span>
                  }
                  open={open.includes(source.name)}
                  onToggle={() => toggle(source.name)}
                >
                  <p className="text-side text-mut">{t('affected', { count: source.machineIds.length })}</p>
                  <ul className="flex flex-wrap gap-2">
                    {source.machineIds.map((id) => (
                      <li key={id} className="min-w-0">
                        <Link
                          href={machineHref(id, 'luecken')}
                          className="inline-flex min-h-[44px] items-center rounded-control bg-up2 px-3 text-[14px] [overflow-wrap:anywhere] hover:underline min-[600px]:min-h-[32px]"
                        >
                          {nameOf(id)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Disclosure>
              )
            })}
          </RowList>
          {rows.length > shown && (
            <TextButton onClick={() => setShown((n) => n + STEP)}>
              {t('more', { count: format.number(rows.length - shown) })}
            </TextButton>
          )}
          <p className="mt-3 text-side text-mut">{t('counting')}</p>
        </>
      )}
      {found && found.unfixed > 0 && (
        <p className="mt-3 border-t border-edge pt-3 text-side text-mut">{t('unfixed', { count: found.unfixed })}</p>
      )}
      {canWrite && found && found.total > 0 && (
        <div className="mt-3.5">
          <ButtonLink href="/bulk-management" variant="primary" size="lg" className="w-full page-md:w-auto">
            {t('updateMany')}
          </ButtonLink>
        </div>
      )}
    </Card>
  )
}
