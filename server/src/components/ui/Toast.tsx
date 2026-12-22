'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { Tone } from './tone'

type ToastOptions = { tone?: Tone; action?: { label: string; onClick(): void } }
type ShowToast = (text: string, options?: ToastOptions) => void
type Item = ToastOptions & { id: number; text: string; remaining: number }

// The inverted surface has no readable tone colours, the icon carries the meaning
const icons = { neutral: null, crit: AlertCircle, warn: AlertTriangle, ok: CheckCircle2 }

const ToastContext = createContext<ShowToast | null>(null)

export function useToast(): ShowToast {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast needs a ToastProvider')
  return toast
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<Item | null>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const count = useRef(0)
  const paused = hovered || focused

  const toast = useCallback<ShowToast>((text, options) => {
    count.current += 1
    setItem({ ...options, id: count.current, text, remaining: options?.action ? 7000 : 4000 })
  }, [])

  const close = useCallback(() => {
    setItem(null)
    setHovered(false)
    setFocused(false)
  }, [])

  useEffect(() => {
    if (!item || paused) return
    const started = Date.now()
    const timer = setTimeout(close, item.remaining)
    return () => {
      clearTimeout(timer)
      item.remaining = Math.max(1000, item.remaining - (Date.now() - started))
    }
  }, [item, paused, close])

  const Icon = item ? icons[item.tone ?? 'neutral'] : null

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* always rendered: a live region that appears together with its text is often not announced */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[80] flex justify-center min-[600px]:bottom-[calc(22px+var(--dock-b,0px))]"
      >
        {item && (
          <div
            key={item.id}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="pointer-events-auto flex w-full items-center gap-3.5 rounded-[14px] bg-btn px-4 py-3 text-[14.5px] text-onbtn shadow-[0_0_0_1px_rgba(255,255,255,0.16)] min-[600px]:w-auto"
          >
            {Icon && <Icon size={18} className="flex-none" aria-hidden />}
            <span className="min-w-0 flex-1 break-words">{item.text}</span>
            {item.action && (
              <button
                type="button"
                onClick={() => {
                  close()
                  item.action?.onClick()
                }}
                className="-my-3 min-h-[44px] flex-none rounded-[4px] font-medium underline underline-offset-[3px] focus-visible:outline-onbtn min-[600px]:-my-1 min-[600px]:min-h-[28px]"
              >
                {item.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
