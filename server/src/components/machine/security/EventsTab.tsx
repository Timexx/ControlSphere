'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { CheckCircle2 } from 'lucide-react'
import { useTerminal } from '@/components/terminal/TerminalProvider'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import EmptyState from '@/components/ui/EmptyState'
import RowList from '@/components/ui/RowList'
import Segmented from '@/components/ui/Segmented'
import TextButton from '@/components/ui/TextButton'
import { useToast } from '@/components/ui/Toast'
import { request } from '@/lib/request'
import EventRow from './EventRow'
import { groupEvents, type SecurityEventRow } from './event-text'
import ListFooter from '@/components/ui/ListFooter'
import { usePaged } from '@/hooks/usePaged'

type State = 'open' | 'resolved'
type MinSeverity = 'all' | 'medium' | 'high'

const SEVERITY_QUERY: Record<MinSeverity, string> = { all: '', medium: 'medium,high,critical', high: 'high,critical' }

type Props = {
  machineId: string
  hostname: string
  version: number
  online: boolean
  canWrite: boolean
  isWindows: boolean
  allChecksRun: boolean
  onChanged(): void
}

export default function EventsTab({
  machineId, hostname, version, online, canWrite, isWindows, allChecksRun, onChanged,
}: Props) {
  const t = useTranslations('machineSecurity.events')
  const toast = useToast()
  const { openTerminal } = useTerminal()
  const [state, setState] = useState<State>('open')
  const [severity, setSeverity] = useState<MinSeverity>('all')
  const [open, setOpen] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)

  const query = new URLSearchParams({ status: state === 'open' ? 'open,ack' : 'resolved', limit: '100' })
  if (SEVERITY_QUERY[severity]) query.set('severity', SEVERITY_QUERY[severity])
  const url = `/api/vms/${machineId}/security/events?${query}`

  const list = usePaged<SecurityEventRow>(url, async (cursor, signal) => {
    const data = await request<{ events: SecurityEventRow[]; nextCursor: string | null }>(
      cursor ? `${url}&${new URLSearchParams({ cursor })}` : url,
      { signal },
    )
    return { items: data.events, next: data.nextCursor, meta: null }
  }, version)

  const groups = list.stale ? [] : groupEvents(list.items)

  const patch = (body: { eventIds: string[] } | { all: true }, status: 'resolved' | 'open') =>
    request(`/api/vms/${machineId}/security/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, status }),
    })

  const setResolved = async (key: string, eventIds: string[], resolved: boolean, undoable: boolean) => {
    setBusy(key)
    try {
      await patch({ eventIds }, resolved ? 'resolved' : 'open')
      onChanged()
      toast(resolved ? t('resolvedToast', { count: eventIds.length }) : t('reopenedToast', { count: eventIds.length }), {
        tone: 'ok',
        action: undoable
          ? { label: t('undo'), onClick: () => void setResolved(key, eventIds, !resolved, false) }
          : undefined,
      })
    } catch (error) {
      console.error('Failed to update security events', error)
      toast(t('updateFailed'), { tone: 'crit' })
    } finally {
      setBusy(null)
    }
  }

  const resolveAll = async () => {
    try {
      await patch({ all: true }, 'resolved')
    } catch (error) {
      console.error('Failed to resolve all security events', error)
      throw new Error(t('updateFailed'))
    }
    onChanged()
    toast(t('allResolvedToast'), { tone: 'ok' })
  }

  const complete = !list.stale && list.next === null

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <Segmented<State>
          label={t('state.label')}
          value={state}
          onChange={setState}
          options={[
            {
              value: 'open',
              label: state === 'open' && complete && severity === 'all'
                ? `${t('state.open')} ${list.items.length}`
                : t('state.open'),
            },
            { value: 'resolved', label: t('state.resolved') },
          ]}
        />
        <Segmented<MinSeverity>
          label={t('filter.label')}
          value={severity}
          onChange={setSeverity}
          options={[
            { value: 'all', label: t('filter.all') },
            { value: 'medium', label: t('filter.medium') },
            { value: 'high', label: t('filter.high') },
          ]}
        />
        {canWrite && state === 'open' && groups.length > 1 && (
          <TextButton className="ml-auto" onClick={() => setConfirmAll(true)}>{t('resolveAll')}</TextButton>
        )}
      </div>

      {groups.length > 0 && (
        <RowList>
          {groups.map((group) => (
            <EventRow
              key={group.key}
              group={group}
              resolved={state === 'resolved'}
              open={open.includes(group.key)}
              onToggle={() =>
                setOpen((keys) => (keys.includes(group.key) ? keys.filter((k) => k !== group.key) : [...keys, group.key]))
              }
              canWrite={canWrite}
              busy={busy === group.key}
              onSetResolved={(resolved) => void setResolved(group.key, group.ids, resolved, true)}
              onTerminal={canWrite && online && !isWindows ? () => openTerminal({ id: machineId, hostname }) : null}
              isWindows={isWindows}
            />
          ))}
        </RowList>
      )}

      {!list.loading && !list.failed && groups.length === 0 && (
        <EmptyState
          icon={CheckCircle2}
          title={severity !== 'all' ? t('empty.filtered') : state === 'open' ? t('empty.open') : t('empty.resolved')}
          text={state === 'open' && severity === 'all' ? (allChecksRun ? t('empty.live') : t('empty.incomplete')) : undefined}
        />
      )}
      <ListFooter list={list} empty={groups.length === 0} />

      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        onConfirm={resolveAll}
        title={t('confirmAll.title')}
        facts={[{ icon: CheckCircle2, text: t('confirmAll.fact') }]}
        confirmLabel={t('resolveAll')}
      />
    </div>
  )
}
