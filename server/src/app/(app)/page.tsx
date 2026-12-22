'use client'

import { useState, useSyncExternalStore } from 'react'
import { MonitorSmartphone } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Inspector, { type Subject } from '@/components/overview/Inspector'
import InstallSteps from '@/components/overview/InstallSteps'
import OverviewSkeleton from '@/components/overview/OverviewSkeleton'
import PulsePlot from '@/components/overview/PulsePlot'
import Tasks from '@/components/overview/Tasks'
import { buildTasks, machineTone, type MachineTone } from '@/components/overview/situation'
import { useHeadlineText } from '@/components/overview/useHeadlineText'
import { useOverview } from '@/components/overview/useOverview'
import { useSession } from '@/components/SessionProvider'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'

const WIDE = '(min-width: 1080px)'

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

type Selection = { kind: 'task' | 'machine'; id: string }

export default function OverviewPage() {
  const t = useTranslations('overview')
  const { role } = useSession()
  const { machines, situation, pulse, latestAgent, retry } = useOverview()
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false)
  // undefined: nothing chosen yet, null: closed by the user
  const [selection, setSelection] = useState<Selection | null | undefined>(undefined)
  const [highlight, setHighlight] = useState<string[] | null>(null)
  const headline = useHeadlineText(machines.data ?? [], situation.data)

  if (!machines.data) {
    return <div className="mt-6">{machines.failed ? <ErrorState text={t('error')} onRetry={retry} /> : <OverviewSkeleton />}</div>
  }

  const list = machines.data
  if (list.length === 0) {
    const mayInstall = role !== null && role !== 'viewer'
    return (
      <div className="mt-6">
        <EmptyState icon={MonitorSmartphone} title={t('empty.title')} text={mayInstall ? t('empty.text') : t('empty.viewer')}>
          {mayInstall && <InstallSteps platforms={['linux', 'windows']} />}
        </EmptyState>
      </div>
    )
  }

  const tasks = buildTasks(list, situation.data, latestAgent)
  const tones: Record<string, MachineTone> = {}
  for (const m of list) tones[m.id] = machineTone(m, situation.data)

  const subjectOf = (chosen: Selection | null | undefined): Subject | null => {
    if (chosen?.kind === 'machine') {
      const machine = list.find((m) => m.id === chosen.id)
      if (machine) return { kind: 'machine', machine, tone: tones[machine.id] }
    }
    const task = tasks.find((candidate) => candidate.id === chosen?.id) ?? tasks[0]
    return task ? { kind: 'task', task } : null
  }
  const subject = subjectOf(selection)
  const open = subject !== null && selection !== null && (wide || selection !== undefined)
  const shownTask = open && subject?.kind === 'task' ? subject.task.id : null
  const shownMachine = open && subject?.kind === 'machine' ? subject.machine.id : null

  return (
    <div className="space-y-5">
      {machines.failed && (
        <p role="status" className="text-side text-warn">
          {t('stale')} <TextButton onClick={retry}>{t('retry')}</TextButton>
        </p>
      )}

      {!situation.data && !situation.failed ? (
        <div className="mt-6 space-y-3">
          <Skeleton className="h-10 w-4/5 max-w-xl" />
          <Skeleton className="h-10 w-3/5 max-w-md" />
        </div>
      ) : (
        <PageHeading title={headline.title} detail={headline.detail} />
      )}

      {situation.failed && (
        <p role="status" className="text-side text-mut">
          {situation.data ? t('situationStale') : t('situationFailed')}{' '}
          <TextButton onClick={retry}>{t('retry')}</TextButton>
        </p>
      )}

      {tasks.length > 0 && (
        <Tasks
          tasks={tasks}
          machines={list}
          selectedId={shownTask}
          onSelect={(id) => setSelection({ kind: 'task', id })}
          onHighlight={setHighlight}
        />
      )}

      <PulsePlot
        machines={list}
        tones={tones}
        pulse={pulse.data}
        pulseFailed={pulse.failed}
        onRetry={retry}
        selectedId={shownMachine}
        onSelect={(id) => setSelection({ kind: 'machine', id })}
        highlight={highlight}
      />

      {subject && (
        <Inspector
          subject={subject}
          open={open}
          onClose={() => setSelection(null)}
          machines={list}
          situation={situation.data}
          pulse={pulse.data}
        />
      )}
    </div>
  )
}
