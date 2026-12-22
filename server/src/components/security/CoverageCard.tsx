'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Check, Clock, HelpCircle, Minus, MinusCircle, XCircle, type LucideIcon } from 'lucide-react'
import Card from '@/components/ui/Card'
import TextButton from '@/components/ui/TextButton'
import { SECURITY_CHECKS } from '@/lib/security-checks'
import { cn } from '@/lib/utils'
import type { Finding } from '@/types/overview'
import { coverageCells, machineHref, type Cell, type CellState, type SecurityMachine } from './situation'

const STEP = 20

const STATES: Record<CellState, { icon: LucideIcon; tone: string }> = {
  ok: { icon: Check, tone: 'text-ok' },
  finding: { icon: AlertTriangle, tone: 'text-warn' },
  offline: { icon: Minus, tone: 'text-mut' },
  inactive: { icon: MinusCircle, tone: 'text-mut' },
  error: { icon: XCircle, tone: 'text-crit' },
  stale: { icon: Clock, tone: 'text-warn' },
  unknown: { icon: HelpCircle, tone: 'text-mut' },
}

function CellMark({ cell, machine }: { cell: Cell; machine: SecurityMachine }) {
  const t = useTranslations('security.coverage')
  const tChecks = useTranslations('securityChecks')
  const { icon: Icon, tone } = STATES[cell.state]
  const text = t(`state.${cell.state}`)
  const icon = <Icon size={16} className={cn('inline-block', cell.critical ? 'text-crit' : tone)} aria-hidden />

  if (cell.tab) {
    return (
      <Link
        href={machineHref(machine.machineId, cell.tab)}
        aria-label={t('open', { check: tChecks(`names.${cell.id}`), machine: machine.hostname })}
        title={text}
        className="-my-1.5 inline-grid h-11 w-full max-w-[32px] place-items-center rounded-[9px] hover:bg-up2 min-[600px]:h-8"
      >
        {icon}
      </Link>
    )
  }
  return (
    <span title={text}>
      {icon}
      <span className="sr-only">{text}</span>
    </span>
  )
}

type Props = { machines: SecurityMachine[]; findings: Finding[] | null }

export default function CoverageCard({ machines, findings }: Props) {
  const t = useTranslations('security.coverage')
  const [all, setAll] = useState(false)

  return (
    <Card title={t('title')}>
      <table className="w-full table-fixed border-collapse text-[13px] min-[600px]:text-[14px]">
        <thead>
          <tr>
            <th scope="col" className="w-[38%]"><span className="sr-only">{t('machine')}</span></th>
            {SECURITY_CHECKS.map((id) => (
              <th key={id} scope="col" className="px-0.5 py-1.5 text-center text-[11px] font-normal text-mut min-[600px]:text-[12.5px]">
                {t(`columns.${id}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(all ? machines : machines.slice(0, STEP)).map((machine) => (
            <tr key={machine.machineId} className="border-t border-edge">
              <th scope="row" className="text-left font-normal">
                <Link
                  href={machineHref(machine.machineId)}
                  title={machine.hostname}
                  className="flex min-h-[44px] items-center underline-offset-[3px] hover:underline min-[600px]:min-h-[32px]"
                >
                  <span className="truncate">{machine.hostname}</span>
                </Link>
              </th>
              {coverageCells(machine, findings).map((cell) => (
                <td key={cell.id} className="px-0.5 py-1.5 text-center">
                  <CellMark cell={cell} machine={machine} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!all && machines.length > STEP && (
        <TextButton onClick={() => setAll(true)}>{t('showAll', { count: machines.length })}</TextButton>
      )}
      <p className="mt-3 text-side text-mut">{t('legend')}</p>
    </Card>
  )
}
