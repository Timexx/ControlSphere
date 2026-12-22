'use client'

import Link from 'next/link'
import { AlertTriangle, Info } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSession } from '@/components/SessionProvider'
import { ButtonLink } from '@/components/ui/Button'
import StatusDot from '@/components/ui/StatusDot'
import { cn } from '@/lib/utils'
import type { Situation } from '@/types/overview'
import { useFindingText } from './useFindingText'
import InstallSteps, { platformOf, type Platform } from './InstallSteps'
import { isKernelSource, updateOrder, type OverviewMachine, type Task } from './situation'

interface Props<K extends Task['kind']> {
  task: Extract<Task, { kind: K }>
  machines: OverviewMachine[]
}

const heading = 'text-title'
const link = 'inline-flex min-h-[44px] items-center font-medium underline underline-offset-4 min-[600px]:min-h-[24px]'

export function UpdatesInspector({ task, machines, situation }: Props<'updates'> & { situation: Situation }) {
  const t = useTranslations('overview.inspector')
  const { role } = useSession()
  const entries = updateOrder(machines, situation, task.machineIds, window.location.hostname)
  const restartOnly = task.updateCount === 0
  const top = situation.topSource
  const source = top ? (isKernelSource(top.name) ? t('kernel') : top.name) : null

  return (
    <>
      <h2 className={heading}>
        {restartOnly ? t('restartTitle') : source ? t('sourceTitle', { source }) : t('updatesTitle')}
      </h2>
      <p className="text-mut">
        {restartOnly
          ? t('restartText')
          : source && top
            ? t('sourceText', { source, part: top.critical, total: situation.critical })
            : t('updatesText')}
      </p>
      <ol className="divide-y divide-edge">
        {entries.map(({ machine, state, self }) => (
          <li key={machine.id} className="py-2">
            <Link href={`/machine/${machine.id}`} className={link}>{machine.hostname}</Link>
            <p className="break-words text-side text-mut">
              {state.securityUpdates > 0 && t('updateCount', { count: state.securityUpdates })}
              {state.securityUpdates > 0 && state.kernel && `, ${t('kernelChange', state.kernel)}`}
              {state.securityUpdates > 0 && state.restartPending && ', '}
              {state.restartPending && t('waitsForRestart')}
            </p>
            {self && <p className="text-side text-mut">{t('self')}</p>}
          </li>
        ))}
      </ol>
      <p className="flex gap-2.5 text-side text-mut">
        <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
        {restartOnly ? t('restartNote') : t('updateNote')}
      </p>
      {entries.length === 1 ? (
        <ButtonLink href={`/machine/${entries[0].machine.id}`} variant="primary" size="lg" full>
          {t('openMachine')}
        </ButtonLink>
      ) : role && role !== 'viewer' ? (
        <ButtonLink href="/bulk-management" variant="primary" size="lg" full>{t('bulk')}</ButtonLink>
      ) : null}
    </>
  )
}

export function FindingInspector({ task, machines }: Props<'finding'>) {
  const t = useTranslations('overview.inspector')
  const tSeverity = useTranslations('severity')
  const { title, why } = useFindingText()(task.finding)
  const affected = machines.filter((m) => task.machineIds.includes(m.id))

  return (
    <>
      <h2 className={cn(heading, 'break-words')}>{task.ssh ? t(`finding.${task.ssh}.title`) : title}</h2>
      <p className="break-words text-mut">
        {task.ssh ? t(`finding.${task.ssh}.text`, { count: affected.length }) : why ?? t('finding.other')}
      </p>
      <p className="text-side text-mut">{t('severity', { severity: tSeverity(task.finding.severity) })}</p>
      <ul className="flex flex-wrap gap-1.5">
        {affected.map((m) => (
          <li key={m.id} className="min-w-0">
            <Link
              href={`/machine/${m.id}#ereignisse`}
              className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-[9px] bg-up2 px-2.5 text-side min-[600px]:min-h-[32px]"
            >
              <StatusDot tone={m.status === 'online' ? 'ok' : 'off'} />
              <span className="truncate">{m.hostname}</span>
              {m.status !== 'online' && <span className="text-mut">{t('offline')}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {task.ssh === 'password' && (
        <p className="flex gap-2.5 text-side text-mut">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          {t('finding.lockout')}
        </p>
      )}
    </>
  )
}

export function AgentInspector({ task, machines }: Props<'agent'>) {
  const t = useTranslations('overview.inspector.agent')
  const { role } = useSession()
  const affected = machines.filter((m) => task.machineIds.includes(m.id))
  const platforms = Array.from(new Set<Platform>(affected.map((m) => platformOf(m.osInfo))))

  return (
    <>
      <h2 className={heading}>{t('title', { count: affected.length })}</h2>
      <p className="text-mut">{t('text')}</p>
      <ul className="divide-y divide-edge">
        {affected.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 py-1">
            <Link href={`/machine/${m.id}`} className={link}>{m.hostname}</Link>
            <span className="text-side text-mut">{m.status === 'online' ? t('online') : t('offline')}</span>
          </li>
        ))}
      </ul>
      {role && role !== 'viewer' && (
        <>
          <ol className="list-decimal space-y-1 pl-5">
            {task.allOffline && <li>{t('stepOn')}</li>}
            <li>{t('stepShell')}</li>
            <li>{t('stepRun')}</li>
          </ol>
          <InstallSteps platforms={platforms} />
        </>
      )}
    </>
  )
}
