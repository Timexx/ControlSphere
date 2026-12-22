'use client'

import { useFormatter, useTranslations } from 'next-intl'
import PageHeading from '@/components/ui/PageHeading'
import type { Machine } from './types'
import type { MachineSummary } from './useMachine'

interface Props {
  machine: Machine
  summary: MachineSummary | null
  rebooting: boolean
  updating: boolean
}

export default function MachineHeading({ machine, summary, rebooting, updating }: Props) {
  const t = useTranslations('machinePage.heading')
  const format = useFormatter()
  const name = machine.hostname
  const online = machine.status === 'online'
  const updates = summary?.securityUpdates ?? 0
  const uptime = machine.metrics[0]?.uptime

  const title =
    rebooting ? t('restarting', { name })
    : !online ? t('offline', { name })
    : updating ? t('updating', { name })
    : updates > 0 ? t('updates', { name, count: updates })
    : summary?.restartPending ? t('restartPending', { name })
    : t('quiet', { name })

  const duration = (seconds: number) => {
    if (seconds >= 86_400) return t('days', { count: Math.floor(seconds / 86_400) })
    if (seconds >= 3_600) return t('hours', { count: Math.floor(seconds / 3_600) })
    return t('minutes', { count: Math.max(1, Math.floor(seconds / 60)) })
  }

  let detail: string | undefined
  if (!online) {
    detail = t('offlineSince', { ago: format.relativeTime(new Date(machine.lastSeen), new Date()) })
  } else if (uptime !== undefined) {
    const values = { duration: duration(uptime) }
    detail =
      updates > 0 ? t('uptimeWaiting', values)
      : summary?.restartPending ? t('uptimePending', values)
      : summary?.securityUpdates === 0 ? t('uptimeClean', values)
      : t('uptime', values)
  }

  return <PageHeading title={title} detail={detail} />
}
