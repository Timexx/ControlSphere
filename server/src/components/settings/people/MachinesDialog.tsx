'use client'

import { useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'
import StatusDot from '@/components/ui/StatusDot'
import TextField from '@/components/ui/TextField'
import { useToast } from '@/components/ui/Toast'
import { useLoad } from '@/hooks/useLoad'
import { request } from '@/lib/request'
import { assignmentChanges, filterMachines, type AssignableMachine, type Person } from './people'
import { jsonBody, useErrorText } from './useErrorText'

type Props = { person: Person; onClose(): void; onSaved(): void }

export default function MachinesDialog({ person, onClose, onSaved }: Props) {
  const t = useTranslations('userManagement.machines')
  const common = useTranslations('userManagement')
  const toast = useToast()
  const errorText = useErrorText()
  const url = `/api/admin/users/${person.id}/machines`
  const machines = useLoad<{ machines: AssignableMachine[] }>('/api/machines', 0)
  const access = useLoad<{ machineIds: string[] }>(url, 0)
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  // Saving replaces all assignments, so nothing may be saved before both lists are known
  const all = machines.data?.machines
  const before = access.data ? new Set(access.data.machineIds) : null
  const selected = picked ?? before
  const ready = all !== undefined && before !== null && selected !== null
  const changes = ready ? assignmentChanges(before, selected) : null
  const changed = changes !== null && changes.added + changes.removed > 0
  const shown = all ? filterMachines(all, search) : []

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !changed || !selected) return
    setBusy(true)
    setError(undefined)
    try {
      await request(url, jsonBody('PUT', { machineIds: Array.from(selected) }))
      toast(t('saved', { username: person.username }), { tone: 'ok' })
      onSaved()
    } catch (reason) {
      setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <Dialog open wide onClose={onClose} title={t('title', { username: person.username })} description={t('description')}>
      <form onSubmit={save} className="grid gap-[14px]">
        {!ready ? (
          machines.failed || access.failed ? (
            <ErrorState
              text={t('failed')}
              onRetry={() => {
                machines.retry()
                access.retry()
              }}
            />
          ) : (
            <div role="status" aria-label={t('loading')} className="grid gap-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-48" />
            </div>
          )
        ) : all.length === 0 ? (
          <p className="text-body text-mut">{t('none')}</p>
        ) : (
          <>
            <TextField
              label={t('search')}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              // Enter in the search field must not save
              onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
              autoComplete="off"
            />
            <ul aria-label={t('list')} className="max-h-[40dvh] divide-y divide-edge overflow-y-auto rounded-control bg-up2 px-3.5">
              {shown.map((machine) => (
                <li key={machine.id}>
                  <label className="flex min-h-[52px] cursor-pointer items-center gap-3 py-2">
                    <input
                      type="checkbox"
                      checked={selected.has(machine.id)}
                      onChange={() => toggle(machine.id)}
                      className="h-5 w-5 flex-none accent-[var(--ink)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body [overflow-wrap:anywhere]">{machine.hostname}</span>
                      <span className="block font-mono text-code text-mut">{machine.ip}</span>
                    </span>
                    <span className="flex flex-none items-center gap-1.5 text-side text-mut">
                      <StatusDot tone={machine.status === 'online' ? 'ok' : 'off'} />
                      {t(machine.status === 'online' ? 'online' : machine.status === 'offline' ? 'offline' : 'unknown')}
                    </span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="py-3 text-side text-mut">{t('noMatch')}</li>}
            </ul>
            <p role="status" className="text-side tabular-nums text-mut">
              {t('selected', { count: all.filter((machine) => selected.has(machine.id)).length, total: all.length })}
              {changed && ` ${t('changes', changes)}`}
            </p>
          </>
        )}
        <p role="alert" className="text-side text-crit empty:hidden">{error}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose}>{common('cancel')}</Button>
          <Button size="lg" type="submit" variant="primary" busy={busy} disabled={!changed}>{t('save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
