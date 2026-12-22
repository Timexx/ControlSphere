'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link2, Mail, MonitorUp, Server, type LucideIcon } from 'lucide-react'
import ServerAddressCard from '@/components/settings/general/ServerAddressCard'
import Card from '@/components/ui/Card'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import Skeleton from '@/components/ui/Skeleton'
import { useLoad } from '@/hooks/useLoad'

const EFFECTS: Array<{ key: 'install' | 'agents' | 'existing' | 'mails'; icon: LucideIcon }> = [
  { key: 'install', icon: MonitorUp },
  { key: 'agents', icon: Link2 },
  { key: 'existing', icon: Server },
  { key: 'mails', icon: Mail },
]

export default function SettingsPage() {
  const t = useTranslations('settings.general')
  const [version, setVersion] = useState(0)
  const [saved, setSaved] = useState<string | null>(null)
  const config = useLoad<{ serverUrl: string | null }>('/api/server-config', version)
  const info = useLoad<{ url: string }>('/api/server-info', version)

  if (!config.data) {
    return (
      <div className="mt-6">
        {config.failed ? (
          <ErrorState text={t('failed')} onRetry={config.retry} />
        ) : (
          <div role="status" aria-label={t('loading')} className="grid gap-3.5">
            <Skeleton className="h-16" />
            <Skeleton className="h-64" />
          </div>
        )}
      </div>
    )
  }

  const current = saved ?? config.data.serverUrl

  return (
    <>
      <PageHeading
        title={t(current ? 'heading.set' : 'heading.unset')}
        detail={t(current ? 'heading.setDetail' : 'heading.unsetDetail')}
      />
      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ServerAddressCard
          current={current}
          detected={info.failed ? null : info.data?.url ?? null}
          onSaved={(address) => {
            setSaved(address)
            setVersion((value) => value + 1)
          }}
        />
        <Card title={t('effects.title')}>
          <ul className="grid gap-[9px] text-[14.5px]">
            {EFFECTS.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-2.5">
                <Icon size={18} aria-hidden className="mt-0.5 flex-none text-mut" />
                <span className="min-w-0">{t(`effects.${key}`)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
