'use client'

import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, X } from 'lucide-react'
import StatusDot from '@/components/ui/StatusDot'
import { tabForKey } from '@/components/ui/tabKeys'
import { cn } from '@/lib/utils'
import type { TerminalTab } from './tabs'

export interface TabStatus {
  tone: 'ok' | 'warn' | 'crit' | 'off' | 'busy'
  text: string
}

interface Props {
  tabs: TerminalTab[]
  activeId: string | null
  status: Record<string, TabStatus>
  tabId(id: string): string
  panelId(id: string): string
  /** `stay`: chosen with the arrow keys, so the focus stays on the tabs */
  onSelect(id: string, stay: boolean): void
  onClose(id: string): void
  className?: string
}

export default function TabStrip({ tabs, activeId, status, tabId, panelId, onSelect, onClose, className }: Props) {
  const t = useTranslations('terminalDock')
  const list = useRef<HTMLDivElement>(null)
  const active = tabs.findIndex(({ id }) => id === activeId)

  // scrollIntoView would also move the page
  useEffect(() => {
    const strip = list.current
    const item = strip?.children[active]
    if (!strip || !item) return
    const outer = strip.getBoundingClientRect()
    const inner = item.getBoundingClientRect()
    if (inner.left < outer.left) strip.scrollLeft += inner.left - outer.left
    else if (inner.right > outer.right) strip.scrollLeft += inner.right - outer.right
  }, [active, tabs.length])

  const name = (tab: TerminalTab) =>
    tab.kind === 'update' ? t('updateTab', { hostname: tab.target.hostname })
    : tab.number > 1 ? `${tab.target.hostname} ${tab.number}`
    : tab.target.hostname

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Delete' && activeId) {
      event.preventDefault()
      onClose(activeId)
      return
    }
    const next = tabForKey(event.key, active, tabs.length)
    if (next === null) return
    event.preventDefault()
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus({ preventScroll: true })
    onSelect(tabs[next].id, true)
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={t('tabs')}
      className={cn('flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId
        const { tone, text } = status[tab.id] ?? { tone: 'warn', text: '' }
        return (
          <div
            key={tab.id}
            role="presentation"
            className={cn(
              'flex flex-none items-center rounded-[10px] transition-colors',
              selected ? 'bg-up2 text-ink' : 'text-mut hover:text-ink',
            )}
          >
            <button
              id={tabId(tab.id)}
              type="button"
              role="tab"
              title={`${name(tab)}: ${text}`}
              aria-selected={selected}
              aria-controls={panelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(tab.id, false)}
              onKeyDown={onKeyDown}
              // Like in a browser: the middle button closes
              onAuxClick={(event) => event.button === 1 && onClose(tab.id)}
              className="flex h-11 items-center gap-2 rounded-[10px] pl-3 pr-1 text-side focus-visible:outline-offset-[-2px] min-[600px]:h-[38px]"
            >
              {tone === 'busy'
                ? <Loader2 aria-hidden className="h-3.5 w-3.5 flex-none animate-spin motion-reduce:animate-none" />
                : <StatusDot tone={tone} />}
              <span className="max-w-[130px] truncate min-[600px]:max-w-[220px]">{tab.target.hostname}</span>
              {tab.kind === 'update' && <span className="flex-none text-mut">{t('update')}</span>}
              {tab.kind === 'shell' && tab.number > 1 && <span className="flex-none tabular-nums text-mut">{tab.number}</span>}
              <span className="sr-only">{text}</span>
            </button>
            <button
              type="button"
              aria-label={t('closeTab', { name: name(tab) })}
              title={t('closeTab', { name: name(tab) })}
              tabIndex={selected ? 0 : -1}
              onClick={() => onClose(tab.id)}
              className="grid h-11 w-9 flex-none place-items-center rounded-[10px] text-mut hover:text-ink focus-visible:outline-offset-[-2px] min-[600px]:h-[38px] min-[600px]:w-8"
            >
              <X size={15} aria-hidden />
            </button>
          </div>
        )
      })}
    </div>
  )
}
