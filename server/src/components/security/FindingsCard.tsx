'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFindingText } from '@/components/overview/useFindingText'
import { severityLevel, severityText } from '@/components/machine/security/severity'
import Card from '@/components/ui/Card'
import ErrorState from '@/components/ui/ErrorState'
import RowList from '@/components/ui/RowList'
import TextButton from '@/components/ui/TextButton'
import { cn } from '@/lib/utils'
import type { Finding } from '@/types/overview'
import { machineHref, sortFindings, type SecurityMachine } from './situation'

const STEP = 5

type Props = {
  findings: Finding[] | null
  failed: boolean
  onRetry(): void
  machines: SecurityMachine[]
}

export default function FindingsCard({ findings, failed, onRetry, machines }: Props) {
  const t = useTranslations('security.findings')
  const tSeverity = useTranslations('security.severity')
  const describe = useFindingText()
  const [shown, setShown] = useState(STEP)
  const names = new Map(machines.map((machine) => [machine.machineId, machine.hostname]))
  const list = sortFindings(findings ?? [])
    .map((finding) => ({ ...finding, machineIds: finding.machineIds.filter((id) => names.has(id)) }))
    .filter((finding) => finding.machineIds.length > 0)

  if (!failed && list.length === 0) return null

  return (
    <Card title={t('title')}>
      {failed && <ErrorState text={t('failed')} onRetry={onRetry} />}
      <RowList>
        {list.slice(0, shown).map((finding) => {
          const { title, why } = describe(finding)
          const level = severityLevel(finding.severity)
          return (
            <div key={`${finding.type}:${finding.severity}:${finding.message}`} className="grid gap-1.5 py-3">
              <p className="[overflow-wrap:anywhere]">
                <span className={cn('mr-2 text-side', severityText[level])}>{tSeverity(level)}</span>
                <b className="font-medium">{title}</b>
              </p>
              {why && <p className="text-side text-mut">{why}</p>}
              <ul aria-label={t('machines')} className="flex flex-wrap gap-x-3.5">
                {finding.machineIds.map((id) => (
                  <li key={id} className="min-w-0">
                    <Link
                      href={machineHref(id, 'ereignisse')}
                      className="inline-flex min-h-[44px] items-center text-[14px] underline decoration-mut underline-offset-[3px] [overflow-wrap:anywhere] min-[600px]:min-h-[24px]"
                    >
                      {names.get(id)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </RowList>
      {list.length > shown && (
        <TextButton onClick={() => setShown(list.length)}>{t('showAll', { count: list.length })}</TextButton>
      )}
    </Card>
  )
}
