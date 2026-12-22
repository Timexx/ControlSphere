'use client'

import { useTranslations } from 'next-intl'
import StatusDot from '@/components/ui/StatusDot'
import TextButton from '@/components/ui/TextButton'
import { cn } from '@/lib/utils'
import { onlineIds, toggle } from './selection'
import type { Machine } from './types'

interface Props {
  machines: Machine[]
  chosen: ReadonlySet<string>
  selectedCount: number
  onChange(chosen: Set<string>): void
}

export default function TargetPicker({ machines, chosen, selectedCount, onChange }: Props) {
  const t = useTranslations('bulkManagement.targets')
  const online = onlineIds(machines)
  const all = online.length > 0 && selectedCount === online.length
  const someOffline = online.length < machines.length

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t('label')}</legend>
      <div className="mb-[7px] flex flex-wrap items-center gap-x-3 text-[14px]">
        <span aria-hidden className="font-medium">{t('label')}</span>
        <span role="status" className="tabular-nums text-mut">{t('selected', { count: selectedCount, total: machines.length })}</span>
        <TextButton className="ml-auto" disabled={!online.length} onClick={() => onChange(all ? new Set() : new Set(online))}>
          {all ? t('clear') : t('all')}
        </TextButton>
        {!all && selectedCount > 0 && <TextButton onClick={() => onChange(new Set())}>{t('clear')}</TextButton>}
      </div>
      {machines.length === 0 ? (
        <p className="text-side text-mut">{t('none')}</p>
      ) : (
        <div className="flex max-h-72 flex-wrap gap-1.5 overflow-y-auto p-0.5">
          {machines.map((m) => {
            const offline = m.status !== 'online'
            const pressed = !offline && chosen.has(m.id)
            return (
              <button
                key={m.id}
                type="button"
                disabled={offline}
                aria-pressed={pressed}
                onClick={() => onChange(toggle(chosen, m.id))}
                className={cn(
                  'inline-flex min-h-11 max-w-full items-center gap-2 rounded-[9px] bg-up2 px-3 text-left text-[13.5px] min-[600px]:min-h-[38px]',
                  pressed && 'shadow-[inset_0_0_0_1.5px_var(--ink)]',
                  offline && 'bg-transparent text-mut shadow-[inset_0_0_0_1px_var(--edge)]',
                )}
              >
                <StatusDot tone={offline ? 'off' : 'ok'} />
                <span className="min-w-0 break-all">{m.hostname}</span>
                <span className="text-[12.5px] tabular-nums text-mut">{offline ? t('offline') : m.ip}</span>
              </button>
            )
          })}
        </div>
      )}
      {someOffline && <p className="mt-2 text-side text-mut">{t('offlineHint')}</p>}
    </fieldset>
  )
}
