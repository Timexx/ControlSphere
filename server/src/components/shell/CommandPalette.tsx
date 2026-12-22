'use client'

import { useEffect, useId, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { filterEntries } from './palette'
import type { Role } from './routes'
import { usePaletteEntries, type PaletteEntry } from './usePaletteEntries'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: Role | null
  onAddMachine: () => void
}

export default function CommandPalette({ open, onOpenChange, role, onAddMachine }: CommandPaletteProps) {
  const t = useTranslations('shell')
  const { entries, loading, failed } = usePaletteEntries(open, role, onAddMachine)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const returnTo = useRef<HTMLElement | null>(null)
  const pending = useRef<(() => void) | null>(null)
  const listId = useId()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      const target = event.target instanceof Element ? event.target : null
      // The shell in the terminal needs Ctrl+K itself
      if (target?.closest('.xterm')) return
      // Never on top of another dialog, e.g. the password confirmation
      if (!open && target?.closest('[role="dialog"][data-state="open"], [role="alertdialog"]')) return
      event.preventDefault()
      onOpenChange(!open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setIndex(0)
  }, [open])

  const found = filterEntries(entries, query)
  const active = Math.min(index, Math.max(0, found.length - 1))
  const optionId = (entry: PaletteEntry) => `${listId}-${entry.id}`
  const activeId = found[active] ? optionId(found[active]) : undefined

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  // Runs after closing, so that a dialog opened by the entry keeps the focus
  const choose = (entry: PaletteEntry) => {
    pending.current = entry.run
    onOpenChange(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-scrim backdrop-blur-[7px]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            // Radix focuses the input itself; this is only the place to return to
            returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            returnTo.current?.focus({ preventScroll: true })
            const run = pending.current
            pending.current = null
            run?.()
          }}
          className="fixed left-1/2 top-4 z-[70] flex max-h-[calc(100dvh-32px)] w-[calc(100%-24px)] max-w-[560px] -translate-x-1/2 flex-col overflow-hidden rounded-[22px] bg-up text-ink shadow-[0_24px_60px_-20px_var(--scrim),inset_0_0_0_1px_var(--edge)] min-[600px]:top-[88px] min-[600px]:max-h-[calc(100dvh-104px)] min-[600px]:w-[calc(100%-32px)]"
        >
          <Dialog.Title className="sr-only">{t('palette.title')}</Dialog.Title>
          <input
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            aria-label={t('search.button')}
            placeholder={t('search.button')}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter') {
                event.preventDefault()
                if (found[active]) choose(found[active])
                return
              }
              const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
              if (!step || !found.length) return
              event.preventDefault()
              setIndex((active + step + found.length) % found.length)
            }}
            className="h-[60px] w-full flex-none border-b border-edge bg-transparent px-5 text-[18px] outline-none placeholder:text-mut"
          />
          <ul id={listId} role="listbox" aria-label={t('palette.results')} className="min-h-0 overflow-y-auto p-2">
            {found.map((entry, i) => (
              <li
                key={entry.id}
                id={optionId(entry)}
                role="option"
                aria-selected={i === active}
                // Keeps the focus in the input
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setIndex(i)}
                onClick={() => choose(entry)}
                className={cn('flex h-[46px] cursor-pointer items-center gap-3 rounded-xl px-[13px]', i === active && 'bg-up2')}
              >
                <entry.icon aria-hidden className="h-[19px] w-[19px] flex-none text-mut" />
                <span className="truncate">{entry.title}</span>
                <small className="ml-auto whitespace-nowrap text-side text-mut">{entry.subtitle}</small>
              </li>
            ))}
          </ul>
          <div role="status">
            {(loading || failed) && (
              <p className="px-5 pb-3 text-side text-mut">{t(failed ? 'palette.machinesFailed' : 'palette.loading')}</p>
            )}
            {found.length === 0 && !loading && <p className="px-5 pb-4 text-mut">{t('palette.empty')}</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
