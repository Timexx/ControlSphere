'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import {
  History, LogIn, PackageCheck, ShieldCheck, TerminalSquare, Users, type LucideIcon,
} from 'lucide-react'
import Badge from '@/components/ui/Badge'
import TextButton from '@/components/ui/TextButton'
import { AREA_ACTIONS } from '@/lib/audit-areas'
import { cn } from '@/lib/utils'
import { AUDIT_AREAS, type AuditArea, type AuditEntry } from '@/types/audit'
import AuditDetails from './AuditDetails'
import { useAuditText } from './useAuditText'

const AREA_ICONS: Record<AuditArea, LucideIcon> = {
  access: LogIn,
  commands: TerminalSquare,
  updates: PackageCheck,
  checks: ShieldCheck,
  admin: Users,
}

const linkClass = 'rounded-[4px] underline decoration-mut underline-offset-[3px]'

export default function AuditRow({ entry }: { entry: AuditEntry }) {
  const t = useTranslations('auditLogs')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const describe = useAuditText()

  const machine = entry.machine
  const href = machine ? `/machine/${encodeURIComponent(machine.id)}` : null
  const { sentence, text } = describe.rich(entry, (chunks) =>
    href ? <Link href={href} className={linkClass}>{chunks}</Link> : chunks)
  const area = AUDIT_AREAS.find((a) => AREA_ACTIONS[a].includes(entry.action))
  const Icon = area ? AREA_ICONS[area] : History
  const date = new Date(entry.createdAt)

  return (
    <div
      className={cn(
        'grid items-start gap-x-2.5 py-3',
        locale === 'de' ? 'grid-cols-[46px_20px_minmax(0,1fr)]' : 'grid-cols-[66px_20px_minmax(0,1fr)]',
        locale === 'de' ? 'page-md:grid-cols-[46px_20px_minmax(0,1fr)_auto]' : 'page-md:grid-cols-[66px_20px_minmax(0,1fr)_auto]',
      )}
    >
      <time dateTime={entry.createdAt} className="text-side tabular-nums text-mut">
        {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
      </time>
      <Icon size={18} className="mt-0.5 text-mut" aria-hidden />
      <p className="min-w-0 text-ink [overflow-wrap:anywhere]">
        {text}
        {!sentence.namesMachine && machine && href && (
          <> · <Link href={href} className={linkClass}>{machine.hostname}</Link></>
        )}
        {entry.severity !== 'info' && (
          <span className="ml-2 inline-block">
            <Badge tone={entry.severity === 'critical' ? 'crit' : 'warn'}>{t(`severity.${entry.severity}`)}</Badge>
          </span>
        )}
      </p>
      <TextButton
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        aria-label={t('details.label', { entry: describe.plain(entry) })}
        onClick={() => setOpen((value) => !value)}
        className="col-start-3 justify-self-start page-md:col-start-4 page-md:justify-self-end"
      >
        {t('details.button')}
      </TextButton>
      {open && (
        <div id={bodyId} className="col-span-full page-md:col-start-3 page-md:col-end-5">
          <AuditDetails entry={entry} />
        </div>
      )}
    </div>
  )
}
