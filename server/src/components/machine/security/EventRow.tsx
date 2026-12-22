'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { AlertTriangle, Check, Info, RotateCcw, TerminalSquare } from 'lucide-react'
import Button from '@/components/ui/Button'
import CodeBlock from '@/components/ui/CodeBlock'
import Disclosure from '@/components/ui/Disclosure'
import { cn } from '@/lib/utils'
import { parseEventMessage, SSH_FIXES, type EventGroup } from './event-text'
import { severityText } from './severity'

type Props = {
  group: EventGroup
  resolved: boolean
  open: boolean
  onToggle(): void
  canWrite: boolean
  busy: boolean
  onSetResolved(resolved: boolean): void
  /** Null if no terminal can be offered */
  onTerminal: (() => void) | null
  isWindows: boolean
}

export default function EventRow({
  group, resolved, open, onToggle, canWrite, busy, onSetResolved, onTerminal, isWindows,
}: Props) {
  const t = useTranslations('machineSecurity.events')
  const tShared = useTranslations('machineSecurity')
  const format = useFormatter()
  const event = parseEventMessage(group.type, group.message)
  const title = event.kind === 'unknown' ? group.message : t(`title.${event.kind}`, event.values)
  const Icon = resolved ? Check : group.severity === 'low' || group.severity === 'info' ? Info : AlertTriangle
  const tone = resolved ? 'text-ok' : severityText[group.severity]
  const fix = !resolved && !isWindows ? SSH_FIXES[event.kind] : undefined
  const when = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })
  const count = group.ids.length

  return (
    <Disclosure
      head={
        <>
          <Icon size={16} className={cn('flex-none', tone)} aria-hidden />
          <b className="min-w-0 font-medium [overflow-wrap:anywhere]">{title}</b>
          {count > 1 && (
            <span className="flex-none text-side tabular-nums text-mut">{t('times', { count })}</span>
          )}
        </>
      }
      aside={<span className={resolved ? 'text-mut' : severityText[group.severity]}>{tShared(`severity.${group.severity}`)}</span>}
      below={
        <span className="block text-side text-mut">
          {resolved ? t('reported', { time: when(group.newest) }) : t('openSince', { time: when(group.oldest) })}
        </span>
      }
      open={open}
      onToggle={onToggle}
    >
      <p className="max-w-[68ch]">{t(`why.${event.kind}`)}</p>
      <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-[18px] gap-y-[9px] text-[14px]">
        {event.found && (
          <>
            <dt className="text-mut">{t('found')}</dt>
            <dd className="font-mono text-code [overflow-wrap:anywhere]">{event.found}</dd>
          </>
        )}
        {event.expected && (
          <>
            <dt className="text-mut">{t('expected')}</dt>
            <dd className="font-mono text-code [overflow-wrap:anywhere]">{event.expected}</dd>
          </>
        )}
        <dt className="text-mut">{t('message')}</dt>
        <dd lang="en" className="[overflow-wrap:anywhere]">{group.message}</dd>
        {count > 1 && (
          <>
            <dt className="text-mut">{t('lastSeen')}</dt>
            <dd>{when(group.newest)}</dd>
          </>
        )}
      </dl>
      {fix && (
        <>
          {event.kind === 'passwordLogin' && <p className="max-w-[68ch] font-medium">{t('keyFirst')}</p>}
          <CodeBlock text={fix} label={t('fix')} />
        </>
      )}
      {(canWrite || onTerminal) && (
        <div className="flex flex-wrap gap-2">
          {onTerminal && !resolved && <Button icon={TerminalSquare} onClick={onTerminal}>{t('terminal')}</Button>}
          {canWrite && (
            <Button icon={resolved ? RotateCcw : Check} busy={busy} onClick={() => onSetResolved(!resolved)}>
              {resolved ? t('reopen') : t('resolve')}
            </Button>
          )}
        </div>
      )}
    </Disclosure>
  )
}
