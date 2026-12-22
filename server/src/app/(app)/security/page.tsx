'use client'

import { useTranslations } from 'next-intl'
import { MonitorSmartphone } from 'lucide-react'
import CoverageCard from '@/components/security/CoverageCard'
import CriticalDots from '@/components/security/CriticalDots'
import DatabaseCard from '@/components/security/DatabaseCard'
import FindingsCard from '@/components/security/FindingsCard'
import MachinesCard from '@/components/security/MachinesCard'
import { buildHeadline, sortMachines, type Sentence } from '@/components/security/situation'
import SourcesCard from '@/components/security/SourcesCard'
import { useSecurityData } from '@/components/security/useSecurityData'
import { useSession } from '@/components/SessionProvider'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'

export default function SecurityPage() {
  const t = useTranslations('security')
  const { role } = useSession()
  const { machines, sources, situation, refresh } = useSecurityData()
  const retry = () => {
    machines.retry()
    sources.retry()
    situation.retry()
  }

  if (!machines.data) {
    return (
      <div className="mt-6">
        {machines.failed ? (
          <ErrorState text={t('page.failed')} onRetry={retry} />
        ) : (
          <div className="grid gap-3">
            <Skeleton className="h-10 w-4/5 max-w-xl" />
            <Skeleton className="h-10 w-3/5 max-w-md" />
            <Skeleton className="mt-4 h-40 w-full" />
            <span role="status" className="sr-only">{t('page.loading')}</span>
          </div>
        )}
      </div>
    )
  }

  const list = sortMachines(machines.data.items)
  if (list.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState icon={MonitorSmartphone} title={t('page.empty')} />
      </div>
    )
  }

  const headline = sources.data || sources.failed ? buildHeadline(list, sources.data) : null
  const say = ({ key, values }: Sentence) => t(`headline.${key}`, values)
  const findings = situation.data?.findings ?? null

  return (
    <div className="min-w-0">
      {headline ? (
        <PageHeading title={say(headline.title)} detail={headline.details.map(say).join(' ') || undefined} />
      ) : (
        <div className="mb-5 mt-6 grid gap-3">
          <Skeleton className="h-10 w-4/5 max-w-xl" />
          <Skeleton className="h-10 w-3/5 max-w-md" />
        </div>
      )}

      {(machines.failed || (sources.failed && sources.data)) && (
        <p role="status" className="mb-3 text-side text-warn">
          {t('page.stale')} <TextButton onClick={retry}>{t('page.retry')}</TextButton>
        </p>
      )}

      {sources.data && <CriticalDots found={sources.data} />}

      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3.5">
          <SourcesCard
            found={sources.data}
            failed={sources.failed && !sources.data}
            onRetry={sources.retry}
            machines={list}
            canWrite={role === 'admin' || role === 'user'}
          />
          <FindingsCard findings={findings} failed={situation.failed} onRetry={situation.retry} machines={list} />
          <MachinesCard machines={list} />
        </div>
        <div className="grid min-w-0 gap-3.5">
          <CoverageCard machines={list} findings={situation.failed ? null : findings} />
          <DatabaseCard isAdmin={role === 'admin'} onSynced={refresh} />
        </div>
      </div>
    </div>
  )
}
