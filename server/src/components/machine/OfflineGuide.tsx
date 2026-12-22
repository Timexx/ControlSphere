'use client'

import { useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import CodeBlock from '@/components/ui/CodeBlock'
import Skeleton from '@/components/ui/Skeleton'
import { useInstallCommands } from '@/hooks/useInstallCommands'

interface Props {
  hostname: string
  isWindows: boolean
  /** The agent is missing or older than the current build */
  reinstall: boolean
}

export default function OfflineGuide({ hostname, isWindows, reinstall }: Props) {
  const t = useTranslations('machinePage.offline')
  const commands = useInstallCommands()

  const steps = [
    t('powerOn'),
    t('network'),
    reinstall ? (isWindows ? t('powershell') : t('shell')) : t('wait'),
    ...(reinstall ? [t('paste')] : []),
  ]

  return (
    <div className="mb-3.5">
      <Card title={t('title', { name: hostname })}>
        <ol className="grid">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-2.5 border-edge py-3 [&+li]:border-t">
              <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-side text-mut ring-1 ring-inset ring-mut">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        {reinstall && (
          <div className="mb-3">
            {commands ? (
              <CodeBlock text={isWindows ? commands.windows : commands.linux} label={t('copy')} />
            ) : (
              <Skeleton className="h-12" />
            )}
          </div>
        )}
        <p className="text-side text-mut">{t('meanwhile')}</p>
      </Card>
    </div>
  )
}
