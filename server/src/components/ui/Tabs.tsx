'use client'

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useFormatter } from 'next-intl'
import { cn } from '@/lib/utils'
import { tabForKey } from './tabKeys'
import { toneBadge, type Tone } from './tone'

type TabsProps<T extends string> = {
  label: string
  tabs: Array<{ id: T; label: string; count?: number; countLabel?: string; tone?: Tone }>
  value: T
  onChange(v: T): void
  children: ReactNode
}

export default function Tabs<T extends string>({ label, tabs, value, onChange, children }: TabsProps<T>) {
  const format = useFormatter()
  const baseId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const active = Math.max(0, tabs.findIndex((tab) => tab.id === value))
  const tabId = (id: T) => `${baseId}-tab-${id}`
  const panelId = `${baseId}-panel`

  // scrollIntoView would also move the page
  useEffect(() => {
    const list = listRef.current
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!list || !tab) return
    const outer = list.getBoundingClientRect()
    const inner = tab.getBoundingClientRect()
    if (inner.left < outer.left) list.scrollLeft += inner.left - outer.left - 20
    else if (inner.right > outer.right) list.scrollLeft += inner.right - outer.right + 20
  }, [value])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = tabForKey(event.key, active, tabs.length)
    if (next === null) return
    event.preventDefault()
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus({ preventScroll: true })
    onChange(tabs[next].id)
  }

  return (
    <>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-edge px-1.5 [scrollbar-width:none] min-[600px]:-mx-[22px] min-[600px]:px-3.5 [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === value
          return (
            <button
              key={tab.id}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={selected ? panelId : undefined}
              tabIndex={index === active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative h-11 flex-none whitespace-nowrap rounded-t-[10px] px-2.5 text-body transition-colors focus-visible:outline-offset-[-2px]',
                selected
                  ? 'font-medium text-ink after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-t-[2px] after:bg-ink'
                  : 'text-mut hover:text-ink',
              )}
            >
              {tab.label}
              {!!tab.count && (
                <>
                  {' '}
                  <span className={cn('ml-1 rounded-[8px] px-[7px] py-px text-[13px] font-medium tabular-nums', toneBadge[tab.tone ?? 'neutral'])}>
                    {format.number(tab.count)}
                  </span>
                  {tab.countLabel && <span className="sr-only"> {tab.countLabel}</span>}
                </>
              )}
            </button>
          )
        })}
      </div>
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabs[active] ? tabId(tabs[active].id) : undefined}
        tabIndex={0}
        className="min-w-0 pt-3.5"
      >
        {children}
      </div>
    </>
  )
}
