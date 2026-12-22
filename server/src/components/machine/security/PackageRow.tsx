'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import CodeBlock from '@/components/ui/CodeBlock'
import Disclosure from '@/components/ui/Disclosure'
import { updateCommand } from './update-command'

export interface InstalledPackage {
  id: string
  name: string
  version: string
  status: string
  manager: string | null
}

type Props = {
  item: InstalledPackage
  disabled: boolean
  /** Null if nothing can be installed from here */
  onInstall: (() => void) | null
}

export default function PackageRow({ item, disabled, onInstall }: Props) {
  const t = useTranslations('machineSecurity.packages')
  const [open, setOpen] = useState(false)
  const security = item.status === 'security_update'
  const badge = security ? t('securityUpdate') : item.status === 'update_available' ? t('update') : null

  const name = (
    <>
      <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
      {badge && <Badge tone="warn">{badge}</Badge>}
    </>
  )
  const version = (
    <span className="text-right font-mono text-code text-mut [overflow-wrap:anywhere]">{item.version}</span>
  )

  if (!badge) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 py-3">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{name}</span>
        {version}
      </div>
    )
  }

  const command = updateCommand(item.manager, item.name)
  return (
    <Disclosure head={name} aside={version} open={open} onToggle={() => setOpen((value) => !value)}>
      <p className="max-w-[68ch] text-mut">{t(security ? 'securityExplanation' : 'updateExplanation')}</p>
      {onInstall && <Button disabled={disabled} onClick={onInstall}>{t('install')}</Button>}
      {command && (
        <>
          <CodeBlock text={command} label={t('command')} />
          <p className="text-side text-mut">{t('afterUpdate')}</p>
        </>
      )}
    </Disclosure>
  )
}
