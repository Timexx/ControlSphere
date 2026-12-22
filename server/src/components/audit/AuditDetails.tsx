'use client'

import { useLocale, useTranslations } from 'next-intl'
import CodeBlock from '@/components/ui/CodeBlock'
import type { AuditEntry } from '@/types/audit'
import { detailFields, type DetailField } from './audit-details'

/** Details come from machines and attackers: everything here is rendered as plain text. */
export default function AuditDetails({ entry }: { entry: AuditEntry }) {
  const t = useTranslations('auditLogs')
  const locale = useLocale()
  const time = (value: string) => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23' })

  const show = (field: DetailField) => {
    if (field.kind === 'time') return time(field.value)
    if (field.kind === 'boolean') return t(field.value === 'true' ? 'details.yes' : 'details.no')
    if (field.kind === 'role') return t(`roles.${field.value}`)
    if (field.kind === 'duration') return t('details.seconds', { count: Number(field.value) })
    return field.value
  }

  const fields = typeof entry.details === 'object' && entry.details ? detailFields(entry.details) : []
  const code = fields.filter((field) => field.kind === 'code')
  const rows: Array<[string, string]> = [
    [t('details.time'), time(entry.createdAt)],
    [t('details.person'), entry.username ?? t('actor.gone')],
    ...(entry.machine ? [[t('details.machine'), entry.machine.hostname] as [string, string]] : []),
    [t('details.severity'), t(`severity.${entry.severity}`)],
    ...fields
      .filter((field) => field.kind !== 'code')
      .map((field): [string, string] => [field.known ? t(`fields.${field.key}`) : field.key, show(field)]),
    [t('details.action'), entry.action],
    [t('details.id'), entry.id],
  ]

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 pb-1 pt-1">
      {code.map((field) => <CodeBlock key={field.key} text={field.value} label={t('fields.command')} />)}
      {typeof entry.details === 'string' && (
        <p className="whitespace-pre-wrap font-mono text-code text-ink [overflow-wrap:anywhere]">{entry.details}</p>
      )}
      <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-[18px] gap-y-[9px] text-[14px]">
        {rows.map(([label, value], index) => (
          <div key={index} className="contents">
            <dt className="text-mut [overflow-wrap:anywhere]">{label}</dt>
            <dd className="text-ink [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
