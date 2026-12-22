'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Maximize, PanelBottom, PanelRight, Plus, X } from 'lucide-react'
import { useRealtime } from '@/components/RealtimeProvider'
import Terminal from '@/components/Terminal'
import IconButton from '@/components/ui/IconButton'
import { cn } from '@/lib/utils'
import { canDockRight, DOCK_KEY, fitDock, isCramped, parseDock, type Dock, type DockSettings } from './dock'
import { MAX_TABS, type TerminalTab, type TerminalTarget } from './tabs'
import TabStrip, { type TabStatus } from './TabStrip'
import type { UpdateRun } from './update-run'

const KEY_STEP = 24
const POSITIONS = [
  { dock: 'bottom', icon: PanelBottom },
  { dock: 'right', icon: PanelRight },
  { dock: 'full', icon: Maximize },
] as const

function readSettings(): DockSettings {
  try {
    return parseDock(localStorage.getItem(DOCK_KEY))
  } catch {
    return parseDock(null)
  }
}

const readViewport = () => ({ width: window.innerWidth, height: window.innerHeight })

interface TerminalDockProps {
  tabs: TerminalTab[]
  activeId: string | null
  /** Latest update of each machine */
  runs: Readonly<Record<string, UpdateRun>>
  onSelect(id: string): void
  onNew(target: TerminalTarget): void
  onCloseTab(id: string): void
  /** All tabs */
  onClose(): void
  onCancelUpdate(machineId: string): void
  onContinue(id: string, target: TerminalTarget): void
  onAuthorize(hostname: string): Promise<boolean>
  onCoverChange(covered: boolean): void
}

/**
 * Tabs, position and size of the terminals. Only styles change, so each xterm
 * and its session stay as they are.
 */
export default function TerminalDock({
  tabs, activeId, runs, onSelect, onNew, onCloseTab, onClose, onCancelUpdate, onContinue, onAuthorize, onCoverChange,
}: TerminalDockProps) {
  const t = useTranslations('terminalDock')
  const { socket } = useRealtime()
  const [settings, setSettings] = useState(readSettings)
  const [viewport, setViewport] = useState(readViewport)
  const [status, setStatus] = useState<Record<string, TabStatus>>({})
  const baseId = useId()
  const stayOnTabs = useRef(false)
  const active = tabs.find(({ id }) => id === activeId)
  const frame = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const visible = fitDock(settings, viewport)
  const { dock, height, width } = visible
  const cramped = isCramped(visible, viewport.width)

  useEffect(() => {
    const measure = () => setViewport(readViewport())
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(DOCK_KEY, JSON.stringify(settings))
    } catch {
      // Private mode: the choice only lasts as long as the page
    }
  }, [settings])

  // The shell keeps this space free
  useLayoutEffect(() => {
    const { style } = document.documentElement
    style.setProperty('--dock-b', dock === 'bottom' ? `${height}px` : '0px')
    style.setProperty('--dock-r', dock === 'right' ? `${width}px` : '0px')
    return () => {
      style.removeProperty('--dock-b')
      style.removeProperty('--dock-r')
    }
  }, [dock, height, width])

  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-cramped', cramped)
    return () => document.documentElement.removeAttribute('data-cramped')
  }, [cramped])

  useEffect(() => {
    onCoverChange(dock === 'full')
    return () => onCoverChange(false)
  }, [dock, onCoverChange])

  /** Back to typing without another click */
  const focusTerminal = useCallback(() => {
    frame.current?.querySelector<HTMLElement>('[data-active] .xterm-helper-textarea')?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!stayOnTabs.current) focusTerminal()
    stayOnTabs.current = false
  }, [activeId, focusTerminal])

  const move = (next: Dock) => {
    setSettings((current) => ({ ...current, dock: next, back: next === 'full' ? current.back : next }))
    focusTerminal()
  }

  const select = (id: string, stay: boolean) => {
    if (id !== activeId) {
      stayOnTabs.current = stay
      onSelect(id)
    } else if (!stay) focusTerminal()
  }

  const onStatus = useCallback((id: string, next: TabStatus) => {
    setStatus((current) => ({ ...current, [id]: next }))
  }, [])

  // The shell takes every other key, also Tab
  const onShortcut = (event: KeyboardEvent) => {
    if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) return
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step || tabs.length < 2) return
    event.preventDefault()
    event.stopPropagation()
    const index = tabs.findIndex(({ id }) => id === activeId)
    select(tabs[(index + step + tabs.length) % tabs.length].id, false)
  }

  const resize = (dx: number, dy: number) => setSettings((current) => {
    // From the visible size, a stored one may be larger than the window
    const visible = fitDock(current, viewport)
    return dock === 'right'
      ? { ...current, width: fitDock({ ...visible, width: visible.width - dx }, viewport).width }
      : { ...current, height: fitDock({ ...visible, height: visible.height - dy }, viewport).height }
  })

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    resize(event.clientX - drag.current.x, event.clientY - drag.current.y)
    drag.current = { x: event.clientX, y: event.clientY }
  }
  const endDrag = () => {
    drag.current = null
  }
  const onGripKey = (event: KeyboardEvent) => {
    const step = { ArrowUp: -KEY_STEP, ArrowLeft: -KEY_STEP, ArrowDown: KEY_STEP, ArrowRight: KEY_STEP }[event.key]
    if (!step) return
    event.preventDefault()
    if (dock === 'right') resize(step, 0)
    else resize(0, step)
  }

  return (
    <>
      {dock === 'full' && (
        <div aria-hidden className="fixed inset-0 z-[60] bg-[rgba(0,0,0,0.72)]" onClick={() => move(settings.back)} />
      )}
      <section
        ref={frame}
        data-theme="dark"
        aria-label={t('label', { hostname: active?.target.hostname ?? '' })}
        onKeyDownCapture={onShortcut}
        style={dock === 'bottom' ? { height } : dock === 'right' ? { width } : undefined}
        className={cn(
          'terminal-dock fixed z-[61] flex flex-col overflow-hidden bg-[#0b0c0e] text-ink',
          dock === 'bottom' && 'terminal-dock-bottom inset-x-0 bottom-0 rounded-t-card',
          dock === 'right' && 'terminal-dock-right inset-y-0 right-0 rounded-l-card',
          dock === 'full' && 'terminal-dock-full inset-4 rounded-card',
        )}
      >
        {dock !== 'full' && (
          <div
            role="separator"
            tabIndex={0}
            aria-label={t('resize')}
            aria-orientation={dock === 'right' ? 'vertical' : 'horizontal'}
            aria-valuenow={dock === 'right' ? width : height}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onGripKey}
            className={cn(
              'group absolute z-10 flex touch-none items-center justify-center',
              dock === 'right' ? 'inset-y-0 left-0 w-2.5 cursor-ew-resize' : 'inset-x-0 top-0 h-2.5 cursor-ns-resize',
            )}
          >
            <span className={cn('rounded-full bg-mf transition-colors group-hover:bg-mut', dock === 'right' ? 'h-10 w-1' : 'h-1 w-10')} />
          </div>
        )}
        <header className="flex flex-wrap items-center gap-1 border-b border-edge py-2 pl-3 pr-2 min-[600px]:flex-nowrap">
          <TabStrip
            tabs={tabs}
            activeId={activeId}
            status={status}
            tabId={(id) => `${baseId}-tab-${id}`}
            panelId={(id) => `${baseId}-panel-${id}`}
            onSelect={select}
            onClose={onCloseTab}
            // A phone shows several tabs in a row of their own
            className={tabs.length > 1 ? 'max-[599px]:order-last max-[599px]:basis-full' : 'max-[599px]:flex-1'}
          />
          {active && (
            <IconButton
              label={tabs.length < MAX_TABS ? t('newTab', { hostname: active.target.hostname }) : t('tooMany', { count: MAX_TABS })}
              icon={Plus}
              disabled={tabs.length >= MAX_TABS}
              onClick={() => onNew(active.target)}
            />
          )}
          <div role="group" aria-label={t('position')} className="ml-auto flex gap-0.5 pl-1">
            {POSITIONS.filter(({ dock: position }) => position !== 'right' || canDockRight(viewport.width)).map(({ dock: position, icon }) => (
              <IconButton key={position} label={t(position)} icon={icon} pressed={dock === position} onClick={() => move(position)} />
            ))}
          </div>
          <IconButton label={t('close')} icon={X} onClick={onClose} />
        </header>
        <div className="relative min-h-0 flex-1">
          {tabs.map((tab) => (
            // Invisible instead of not displayed: background tabs keep the right size
            <div
              key={tab.id}
              id={`${baseId}-panel-${tab.id}`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${tab.id}`}
              data-active={tab.id === activeId || undefined}
              className={cn('absolute inset-0 flex flex-col', tab.id !== activeId && 'invisible')}
            >
              <Terminal
                tabId={tab.id}
                machineId={tab.target.id}
                socket={socket}
                update={tab.kind === 'update' ? runs[tab.target.id] : undefined}
                onStatus={onStatus}
                onCancelUpdate={() => onCancelUpdate(tab.target.id)}
                onContinue={() => onContinue(tab.id, tab.target)}
                onAuthorize={() => onAuthorize(tab.target.hostname)}
              />
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
