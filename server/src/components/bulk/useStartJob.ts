'use client'

import { createElement, useRef, useState } from 'react'
import { ListOrdered, Server, TerminalSquare, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useStepUp } from '@/components/StepUpProvider'
import { isCriticalCommand } from '@/lib/critical-commands'
import { jobBody, usesSelection, type FormState } from './form'
import type { DryRun, Job, Machine } from './types'

type Body = ReturnType<typeof jobBody>

interface Answer {
  status: number
  data: Record<string, unknown> | null
}

async function post(body: Body & { dryRun?: true }): Promise<Answer> {
  const res = await fetch('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (res.status === 401) window.location.href = '/login'
  return { status: res.status, data: await res.json().catch(() => null) }
}

const isOk = (answer: Answer) => answer.status >= 200 && answer.status < 300 && answer.data !== null

/** How many machine names the confirmation lists. */
const NAMES = 8

interface Options {
  form: FormState
  source: Job | null
  selected: Machine[]
  onStarted(jobId: string): void
}

export function useStartJob({ form, source, selected, onStarted }: Options) {
  const t = useTranslations('bulkManagement.start')
  const { confirm } = useStepUp()
  const [busy, setBusy] = useState<'start' | 'dry' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dry, setDry] = useState<{ key: string; result: DryRun } | null>(null)
  const running = useRef(false)

  const body = jobBody(form, source, selected.map((m) => m.id))
  const key = JSON.stringify(body)

  const messageOf = (answer: Answer) => {
    if (answer.data?.code === 'machine_access_denied') return t('denied')
    if (answer.data?.code === 'step_up_required') return t('stepUp')
    const text = answer.data?.error
    if (text === 'No target machines matched the selection') return t('noTargets')
    return typeof text === 'string' ? text : t('failed')
  }

  const exclusively = async (kind: 'start' | 'dry', task: () => Promise<void>) => {
    if (running.current) return
    running.current = true
    setBusy(kind)
    setError(null)
    try {
      await task()
    } catch {
      setError(t('offline'))
    } finally {
      running.current = false
      setBusy(null)
    }
  }

  const resolve = async (): Promise<DryRun | null> => {
    const answer = await post({ ...body, dryRun: true })
    if (isOk(answer)) return answer.data as unknown as DryRun
    setError(messageOf(answer))
    return null
  }

  const dryRun = () => exclusively('dry', async () => {
    setDry(null)
    const result = await resolve()
    if (result) setDry({ key, result })
  })

  const start = () => exclusively('start', async () => {
    let names = selected.map((m) => m.hostname)
    if (!usesSelection(source)) {
      // Only the server knows who belongs to a group or a query right now
      const result = await resolve()
      if (!result) return
      if (!result.total) return setError(t('noTargets'))
      names = result.targets.map((m) => m.hostname)
    }
    const { strategy, mode } = body
    const shown = names.slice(0, NAMES).join(', ')
    const ask = () => confirm({
      title: t('title'),
      facts: [
        { icon: TerminalSquare, text: createElement('code', { className: 'whitespace-pre-wrap break-all font-mono' }, body.command) },
        { icon: Server, text: t('targets', { count: names.length, names: shown, more: Math.max(0, names.length - NAMES) }) },
        mode === 'rolling'
          ? { icon: ListOrdered, text: t('rolling', { size: strategy.batchSize, wait: strategy.waitSeconds, percent: strategy.stopOnFailurePercent }) }
          : { icon: Zap, text: t('parallel', { count: strategy.concurrency }) },
      ],
      confirmLabel: t('confirm'),
      danger: isCriticalCommand(body.command),
    })

    if (!(await ask())) return
    let answer = await post(body)
    // The approval ran out in between: ask once more, never in a loop
    if (answer.data?.code === 'step_up_required') {
      if (!(await ask())) return
      answer = await post(body)
    }
    if (!isOk(answer) || typeof answer.data?.id !== 'string') return setError(messageOf(answer))
    setDry(null)
    onStarted(answer.data.id)
  })

  return { busy, error, dry: dry?.key === key ? dry.result : null, dryRun, start }
}
