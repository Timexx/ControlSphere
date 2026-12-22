'use client'

import { useLocale, useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import RowList from '@/components/ui/RowList'
import type { AuditEntry } from '@/types/audit'
import AuditRow from './AuditRow'
import { groupByDay, relativeDay } from './audit-days'

export default function AuditList({ entries }: { entries: AuditEntry[] }) {
  const t = useTranslations('auditLogs')
  const locale = useLocale()
  const now = new Date()

  const label = (date: Date) => {
    const relative = relativeDay(date, now)
    const text = date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      weekday: relative ? undefined : 'long',
      year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    })
    return relative ? t(`day.${relative}`, { date: text }) : text
  }

  return (
    <div className="grid gap-3.5">
      {groupByDay(entries).map((day) => (
        <Card key={day.key} title={label(day.date)}>
          <RowList>
            {day.entries.map((entry) => <AuditRow key={entry.id} entry={entry} />)}
          </RowList>
        </Card>
      ))}
    </div>
  )
}
