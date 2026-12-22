'use client'

import { useTranslations } from 'next-intl'
import PageHeading from '@/components/ui/PageHeading'
import { parseTime, type FormState } from './form'
import { daysSummary, type ServerState } from './summary'
import { parseRecipients } from './validate'

/** Speaks about what is saved, not about what is being typed. */
export default function NotificationHeading({ saved, server }: { saved: FormState; server: ServerState }) {
  const t = useTranslations('notifications')
  if (!saved.enabled) return <PageHeading title={t('heading.off')} detail={t('heading.offDetail')} />
  if (server === 'failing') return <PageHeading title={t('heading.failing')} detail={t('heading.failingDetail')} />

  const time = parseTime(saved.time)
  const days = daysSummary(saved.days)
  const names = days.kind === 'list'
    ? days.keys.map((key) => t(`report.weekdays.${key}`)).join(', ')
    : t(`heading.${days.kind}`)
  return (
    <PageHeading
      title={t('heading.on', { count: parseRecipients(saved.recipients).length })}
      detail={saved.digestEnabled && time ? t('heading.report', { days: names, time: saved.time }) : t('heading.noReport')}
    />
  )
}
