'use client'

import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import Disclosure from '@/components/ui/Disclosure'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import { lookupPort } from '@/lib/well-known-ports'
import { cn } from '@/lib/utils'
import { severityLevel, severityText } from './severity'
import { useLoad } from '@/hooks/useLoad'

interface Port {
  id: string
  port: number
  proto: string
  service: string
  state: string
  lastSeen: string
}

export default function PortsRow({ machineId, version }: { machineId: string; version: number }) {
  const t = useTranslations('machineSecurity.ports')
  const tShared = useTranslations('machineSecurity')
  const format = useFormatter()
  const [open, setOpen] = useState(false)
  const { data, failed, retry } = useLoad<{ ports?: Port[] }>(`/api/vms/${machineId}/security`, version)
  const ports = data?.ports

  return (
    <Disclosure
      head={<b className="min-w-0 font-medium">{t('title')}</b>}
      aside={<span className="text-mut">{ports ? (ports.length > 0 ? format.number(ports.length) : t('noneShort')) : ''}</span>}
      open={open}
      onToggle={() => setOpen((value) => !value)}
    >
      {failed && <ErrorState text={tShared('loadFailed')} onRetry={retry} />}
      {!ports && !failed && <Skeleton className="w-1/2" />}
      {ports && ports.length === 0 && <p className="text-mut">{t('none')}</p>}
      {ports && ports.length > 0 && (
        <div className="w-full min-w-0">
          <RowList>
            {ports.map((port) => {
              const info = lookupPort(port.port, port.proto, port.service)
              const risk = info?.risk ? severityLevel(info.risk) : null
              return (
                <div key={port.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3.5 py-2.5">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-mono text-code">{port.port}/{port.proto}</span>{' '}
                    {info?.name ?? port.service}
                    {info?.confidence === 'guess' && <span className="text-mut"> ({t('guess')})</span>}
                  </span>
                  <span className={cn('text-right text-side', risk && severityText[risk])}>
                    {risk && t('risk', { level: tShared(`severity.${risk}`) })}
                  </span>
                  <span className="col-span-2 text-side text-mut [overflow-wrap:anywhere]">
                    {info?.description && `${info.description}. `}
                    {port.state}, {t('seen', { time: format.relativeTime(new Date(port.lastSeen), new Date()) })}
                  </span>
                </div>
              )
            })}
          </RowList>
        </div>
      )}
    </Disclosure>
  )
}
