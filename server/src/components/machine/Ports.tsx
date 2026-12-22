'use client'

import { useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import { lookupPort } from '@/lib/well-known-ports'
import type { MachinePort } from './types'

export default function Ports({ ports }: { ports: MachinePort[] }) {
  const t = useTranslations('machinePage.ports')
  const unique = Array.from(new Map(ports.map((p) => [`${p.port}/${p.proto.toLowerCase()}`, p])))

  return (
    <Card title={t('title')}>
      {unique.length === 0 ? (
        <p className="text-side text-mut">{t('none')}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {unique.map(([key, port]) => (
            <li key={key} className="rounded-control bg-up2 px-2.5 py-1.5 text-side">
              <b className="font-mono tabular-nums">{port.proto.toLowerCase() === 'tcp' ? port.port : key}</b>{' '}
              <span className="text-mut">{lookupPort(port.port, port.proto, port.service)?.name ?? t('unknown')}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
