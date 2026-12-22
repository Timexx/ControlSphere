'use client'

import { useFormatter, useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import { isAgentOutdated } from './agent-version'
import { parseOsInfo, type Machine } from './types'

export default function Details({ machine, latestAgentVersion }: { machine: Machine; latestAgentVersion: string | null }) {
  const t = useTranslations('machinePage.details')
  const format = useFormatter()
  const os = parseOsInfo(machine.osInfo)
  const { agentVersion } = machine

  const date = (value: string) => format.dateTime(new Date(value), { day: 'numeric', month: 'long', year: 'numeric' })

  let agent = t('agentUnknown')
  if (agentVersion) {
    if (isAgentOutdated(agentVersion, latestAgentVersion)) {
      agent = t('agentOutdated', { version: agentVersion, latest: latestAgentVersion ?? '' })
    } else {
      agent = latestAgentVersion ? t('agentCurrent', { version: agentVersion }) : agentVersion
    }
  }

  const rows: Array<{ label: string; value: string; mono?: boolean; warn?: boolean }> = [
    { label: t('system'), value: `${os.distro} ${os.release}`.trim() || t('unknown') },
    { label: t('kernel'), value: os.kernel || t('unknown'), mono: true },
    { label: t('ip'), value: machine.ip || t('unknown'), mono: true },
    { label: t('agent'), value: agent, warn: !agentVersion || isAgentOutdated(agentVersion, latestAgentVersion) },
    { label: t('since'), value: date(machine.createdAt) },
  ]
  if (machine.status !== 'online') {
    rows.push({
      label: t('lastSeen'),
      value: format.dateTime(new Date(machine.lastSeen), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }),
    })
  }

  return (
    <Card title={t('title')}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-side">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-mut">{row.label}</dt>
            <dd className={`break-words text-right ${row.mono ? 'font-mono' : ''} ${row.warn ? 'text-warn' : ''}`}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
