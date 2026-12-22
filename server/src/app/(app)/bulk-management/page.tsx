'use client'

import { useCallback, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import CommandForm from '@/components/bulk/CommandForm'
import { defaultForm, formFromJob, usesSelection, type FormState } from '@/components/bulk/form'
import JobDialogs, { type Pending } from '@/components/bulk/JobDialogs'
import JobList from '@/components/bulk/JobList'
import JobResult from '@/components/bulk/JobResult'
import { countOf, durationSeconds } from '@/components/bulk/progress'
import { onlineIds, selectedMachines } from '@/components/bulk/selection'
import type { Job, JobDetail } from '@/components/bulk/types'
import { useJobs } from '@/components/bulk/useJobs'
import { useMachines } from '@/components/bulk/useMachines'
import { useSession } from '@/components/SessionProvider'
import { mayChange } from '@/components/shell/routes'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import Skeleton from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { request } from '@/lib/request'

export default function BulkManagementPage() {
  const t = useTranslations('bulkManagement.page')
  const { role } = useSession()

  if (role === null) return <Loading label={t('loading')} />
  if (!mayChange(role)) {
    return <div className="mt-6"><EmptyState heading icon={Lock} title={t('forbiddenTitle')} text={t('forbiddenText')} /></div>
  }
  return <BulkView />
}

function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="mt-6 grid gap-3.5">
      <Skeleton className="h-24" />
      <Skeleton className="h-64" />
    </div>
  )
}

function BulkView() {
  const t = useTranslations('bulkManagement.page')
  const toast = useToast()
  const { machines, failed, reload } = useMachines()
  const jobs = useJobs()
  const [form, setForm] = useState<FormState>(defaultForm)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [source, setSource] = useState<Job | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const command = useRef<HTMLTextAreaElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const reuseRequest = useRef(0)

  const patchForm = useCallback((patch: Partial<FormState>) => setForm((old) => ({ ...old, ...patch })), [])

  const open = (id: string) => {
    jobs.open(id)
    // Below the form on narrow screens
    requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'nearest' }))
  }

  /** Fills the form from an earlier job. Nothing is started. */
  const reuse = async (id: string) => {
    const current = ++reuseRequest.current
    try {
      const { job } = await request<{ job: JobDetail }>(`/api/jobs/${id}`)
      if (current !== reuseRequest.current) return
      const ids = new Set(job.executions.map((e) => e.machineId))
      const online = new Set(onlineIds(machines ?? []).filter((machineId) => ids.has(machineId)))
      setForm(formFromJob(job))
      setChosen(online)
      setSource(job)
      if (usesSelection(job) && online.size < ids.size) toast(t('leftOut', { count: ids.size - online.size }), { tone: 'warn' })
      command.current?.focus()
      command.current?.scrollIntoView({ block: 'center' })
    } catch {
      toast(t('reuseFailed'), { tone: 'crit' })
    }
  }

  if (!machines) {
    return failed
      ? <div className="mt-6"><ErrorState text={t('failed')} onRetry={reload} /></div>
      : <Loading label={t('loading')} />
  }

  const job = jobs.detail
  const counts = countOf(job?.executions ?? [])
  const seconds = job ? durationSeconds(job) : null
  let title = t('title')
  let detail: string | undefined
  if (job?.status === 'RUNNING' || job?.status === 'PENDING') {
    title = t('running')
    detail = t('progress', { done: counts.done, total: counts.total })
  } else if (job?.status === 'SUCCESS') {
    title = t('finished', { count: counts.total })
    detail = seconds === null ? t('noErrors') : t('noErrorsIn', { seconds })
  } else if (job?.status === 'FAILED') {
    title = t('partly')
    detail = t('unsuccessful', { count: counts.unsuccessful, total: counts.total })
  } else if (job?.status === 'ABORTED') {
    title = t('aborted')
  }

  const actions = {
    onAgain: (id: string) => void reuse(id),
    onAbort: (id: string) => setPending({ kind: 'abort', id }),
    onDelete: (id: string) => setPending({ kind: 'delete', id }),
  }

  return (
    <>
      <PageHeading title={title} detail={detail} />
      {failed && <ErrorState text={t('stale')} onRetry={reload} />}
      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <CommandForm
            ref={command}
            machines={machines}
            form={form}
            onForm={patchForm}
            chosen={chosen}
            selected={selectedMachines(machines, chosen)}
            onChosen={setChosen}
            source={source}
            onDropSource={() => setSource(null)}
            onStarted={(id) => {
              setChosen(new Set())
              setSource(null)
              void jobs.reloadList()
              open(id)
            }}
          />
        </div>
        <div className="grid min-w-0 gap-3.5">
          {jobs.openId && (
            <div ref={result} className="min-w-0">
              <JobResult
                key={jobs.openId}
                job={job}
                failed={jobs.detailFailed}
                onRetry={() => void jobs.reloadDetail()}
                onClose={() => jobs.open(null)}
                {...actions}
              />
            </div>
          )}
          <JobList
            jobs={jobs.jobs}
            failed={jobs.listFailed}
            refreshing={jobs.refreshing}
            openId={jobs.openId}
            onReload={() => void jobs.reloadList()}
            onOpen={open}
            {...actions}
          />
        </div>
      </div>
      <JobDialogs
        pending={pending}
        job={jobs.jobs?.find((j) => j.id === pending?.id) ?? (job?.id === pending?.id ? job ?? undefined : undefined)}
        onClose={() => setPending(null)}
        onAbort={jobs.abort}
        onDelete={jobs.remove}
      />
    </>
  )
}
