'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import Card from '@/components/ui/Card'
import RowList from '@/components/ui/RowList'
import TextButton from '@/components/ui/TextButton'
import type { Tone } from '@/components/ui/tone'
import type { SecurityStatus } from '@/lib/security-checks'
import { failedChecks, isOnline, machineHref, shownStatus, type SecurityMachine } from './situation'

const STEP = 10
const TONES: Record<SecurityStatus, Tone> = { critical: 'crit', warn: 'warn', good: 'ok', unknown: 'neutral' }
const LEVELS = ['critical', 'high', 'medium', 'low', 'unknown'] as const
const COLOURS: Record<(typeof LEVELS)[number], string> = {
  critical: 'text-crit', high: 'text-warn', medium: 'text-ink', low: 'text-mut', unknown: 'text-mut',
}

function MachineRow({ machine }: { machine: SecurityMachine }) {
  const t = useTranslations('security.machines')
  const tSeverity = useTranslations('security.severity')
  const tChecks = useTranslations('securityChecks')
  const format = useFormatter()
  const status = shownStatus(machine)
  const failed = failedChecks(machine)
  const { vulnerabilities } = machine

  return (
    <Link href={machineHref(machine.machineId)} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 py-3">
      <span className="grid min-w-0 gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <b className="min-w-0 font-medium underline-offset-[3px] [overflow-wrap:anywhere] group-hover:underline">
            {machine.hostname}
          </b>
          <Badge tone={TONES[status]}>{t(`status.${status}`)}</Badge>
          {machine.securityUpdates > 0 && <Badge tone="warn">{t('securityUpdates', { count: machine.securityUpdates })}</Badge>}
        </span>
        {(vulnerabilities.total > 0 || machine.openEvents > 0) && (
          <span className="flex flex-wrap gap-x-2.5 text-side tabular-nums">
            {LEVELS.filter((level) => vulnerabilities[level] > 0).map((level) => (
              <span key={level} className={COLOURS[level]}>
                {format.number(vulnerabilities[level])} {tSeverity(level)}
              </span>
            ))}
            {machine.openEvents > 0 && <span>{t('openFindings', { count: machine.openEvents })}</span>}
          </span>
        )}
        <span className="text-side text-mut">
          {t(isOnline(machine) ? 'online' : 'offline')}.{' '}
          {machine.lastScanAt
            ? t('lastScan', { time: format.relativeTime(new Date(machine.lastScanAt), new Date()) })
            : t('noScan')}
        </span>
        {failed.length > 0 && (
          <span className="text-side text-mut [overflow-wrap:anywhere]">
            {tChecks('inactive', { count: failed.length })}: {failed.map((check) => tChecks(`names.${check.id}`)).join(', ')}
          </span>
        )}
      </span>
      <ChevronRight size={18} className="flex-none text-mut" aria-hidden />
    </Link>
  )
}

/** `machines` come sorted, the worst first. */
export default function MachinesCard({ machines }: { machines: SecurityMachine[] }) {
  const t = useTranslations('security.machines')
  const [all, setAll] = useState(false)

  return (
    <Card title={t('title')}>
      <RowList>
        {(all ? machines : machines.slice(0, STEP)).map((machine) => (
          <MachineRow key={machine.machineId} machine={machine} />
        ))}
      </RowList>
      {!all && machines.length > STEP && (
        <TextButton onClick={() => setAll(true)}>{t('showAll', { count: machines.length })}</TextButton>
      )}
    </Card>
  )
}
