'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Maximize, PanelBottom, PanelRight } from 'lucide-react'
import { useRealtime } from '@/components/RealtimeProvider'
import Terminal from '@/components/Terminal'
import IconButton from '@/components/ui/IconButton'
import { cn } from '@/lib/utils'
import { canDockRight, DOCK_KEY, fitDock, isCramped, parseDock, type Dock, type DockSettings } from './dock'
import type { TerminalTarget } from './TerminalProvider'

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
  target: TerminalTarget
  onAuthorize(): Promise<boolean>
  onCoverChange(covered: boolean): void
  onClose(): void
}

/** Position and size of the terminal. Only styles change, so xterm and its session stay as they are. */
export default function TerminalDock({ target, onAuthorize, onCoverChange, onClose }: TerminalDockProps) {
  const t = useTranslations('terminalDock')
  const { socket } = useRealtime()
  const [settings, setSettings] = useState(readSettings)
  const [viewport, setViewport] = useState(readViewport)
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

  const move = useCallback((next: Dock) => {
    setSettings((current) => ({ ...current, dock: next, back: next === 'full' ? current.back : next }))
    // Back to typing without another click
    frame.current?.querySelector<HTMLElement>('.xterm-helper-textarea')?.focus({ preventScroll: true })
  }, [])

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
        aria-label={t('label', { hostname: target.hostname })}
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
        <Terminal
          machineId={target.id}
          hostname={target.hostname}
          socket={socket}
          onAuthorize={onAuthorize}
          onClose={onClose}
          controls={(
            <div role="group" aria-label={t('position')} className="flex gap-0.5">
              {POSITIONS.filter(({ dock: position }) => position !== 'right' || canDockRight(viewport.width)).map(({ dock: position, icon }) => (
                <IconButton key={position} label={t(position)} icon={icon} pressed={dock === position} onClick={() => move(position)} />
              ))}
            </div>
          )}
        />
      </section>
    </>
  )
}
