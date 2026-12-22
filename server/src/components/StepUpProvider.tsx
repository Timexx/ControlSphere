'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Eye, EyeOff } from 'lucide-react'
import Button from '@/components/ui/Button'
import type { Fact } from '@/components/ui/ConfirmDialog'
import Dialog from '@/components/ui/Dialog'
import IconButton from '@/components/ui/IconButton'
import TextField from '@/components/ui/TextField'
import { useSession } from './SessionProvider'

export interface StepUpRequest {
  title: string
  facts?: Fact[]
  confirmLabel: string
  danger?: boolean
  /** The user has to type this text as well, e.g. the name of the machine */
  requireText?: string
  /** No dialog while the last confirmation is still valid. The server checks it in any case. */
  allowRecent?: boolean
}

interface StepUp {
  confirm(request: StepUpRequest): Promise<boolean>
  /** Until when the approval is valid (ms), null without one */
  grantedUntil: number | null
  revoke(): void
}

/** An approval that ends while the action is on its way would be refused. */
const MARGIN_MS = 5_000

const StepUpContext = createContext<StepUp | null>(null)

/**
 * Asks for the password before critical actions. The approval itself lives on
 * the server (/api/auth/step-up), which checks it for every action; this is
 * only the dialog in front of it.
 */
export default function StepUpProvider({ children }: { children: ReactNode }) {
  const { stepUpSeconds } = useSession()
  const [request, setRequest] = useState<StepUpRequest | null>(null)
  const [grantedUntil, setGrantedUntil] = useState<number | null>(null)
  const answer = useRef<((confirmed: boolean) => void) | null>(null)
  const grantRef = useRef<number | null>(null)

  const setGrant = useCallback((until: number | null) => {
    grantRef.current = until
    setGrantedUntil(until)
  }, [])

  // After a reload, or if another tab confirmed or ended it
  useEffect(() => {
    setGrant(stepUpSeconds > 0 ? Date.now() + stepUpSeconds * 1000 : null)
  }, [stepUpSeconds, setGrant])

  useEffect(() => {
    if (grantedUntil === null) return
    const timer = setTimeout(() => setGrant(null), grantedUntil - Date.now())
    return () => clearTimeout(timer)
  }, [grantedUntil, setGrant])

  const finish = useCallback((confirmed: boolean) => {
    answer.current?.(confirmed)
    answer.current = null
    setRequest(null)
  }, [])

  const confirm = useCallback((next: StepUpRequest) => {
    if (next.allowRecent && (grantRef.current ?? 0) - MARGIN_MS > Date.now()) return Promise.resolve(true)
    // A second question replaces the first, which counts as refused
    answer.current?.(false)
    setRequest(next)
    return new Promise<boolean>((resolve) => {
      answer.current = resolve
    })
  }, [])

  const revoke = useCallback(() => {
    void fetch('/api/auth/step-up', { method: 'DELETE' })
      .then((res) => {
        if (res.ok) setGrant(null)
      })
      .catch(() => {})
  }, [setGrant])

  const value = useMemo(() => ({ confirm, grantedUntil, revoke }), [confirm, grantedUntil, revoke])

  return (
    <StepUpContext.Provider value={value}>
      {children}
      {request && (
        <PasswordDialog
          request={request}
          onCancel={() => finish(false)}
          onGranted={(seconds) => {
            setGrant(Date.now() + seconds * 1000)
            finish(true)
          }}
        />
      )}
    </StepUpContext.Provider>
  )
}

export function useStepUp(): StepUp {
  const stepUp = useContext(StepUpContext)
  if (!stepUp) throw new Error('useStepUp needs a StepUpProvider')
  return stepUp
}

function PasswordDialog({ request, onCancel, onGranted }: {
  request: StepUpRequest
  onCancel(): void
  onGranted(validForSeconds: number): void
}) {
  const t = useTranslations('stepUp')
  const [password, setPassword] = useState('')
  const [typed, setTyped] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const field = useRef<HTMLInputElement>(null)
  const active = useRef(true)

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  const { title, facts, confirmLabel, danger, requireText } = request
  const textMissing = requireText !== undefined && typed !== requireText

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || textMissing) return
    if (!password) {
      setError(t('missing'))
      field.current?.focus()
      return
    }
    setBusy(true)
    setError(undefined)
    let message = t('failed')
    try {
      const res = await fetch('/api/auth/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await res.json().catch(() => null)
      if (!active.current) return
      if (res.ok) return onGranted(data?.validForSeconds ?? 0)
      if (data?.code === 'no_session') {
        window.location.href = '/login'
        return
      }
      if (data?.code === 'wrong_password') message = t('wrong')
      if (data?.code === 'too_many_attempts') message = t('tooMany', { seconds: Number(data.retryAfterSeconds) || 0 })
    } catch {
      message = t('offline')
    }
    if (!active.current) return
    setPassword('')
    setBusy(false)
    setError(message)
    field.current?.focus()
  }

  return (
    <Dialog open onClose={onCancel} title={title}>
      <form onSubmit={submit} className="grid gap-5">
        {facts && facts.length > 0 && (
          <ul className="grid gap-2.5 text-body">
            {facts.map(({ icon: Icon, text }, index) => (
              <li key={index} className="grid grid-cols-[20px_minmax(0,1fr)] gap-2.5">
                <Icon aria-hidden className="mt-0.5 h-[18px] w-[18px] text-mut" />
                <span className="[overflow-wrap:anywhere]">{text}</span>
              </li>
            ))}
          </ul>
        )}
        {requireText !== undefined && (
          <TextField
            label={t('typeText', { text: requireText })}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <TextField
            ref={field}
            label={t('password')}
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setError(undefined)
            }}
            autoComplete="current-password"
            autoFocus={requireText === undefined}
            aria-invalid={error !== undefined}
            aria-describedby={error ? 'step-up-error' : undefined}
          />
          <IconButton
            label={visible ? t('hide') : t('show')}
            icon={visible ? EyeOff : Eye}
            pressed={visible}
            onClick={() => setVisible(!visible)}
          />
        </div>
        <p id="step-up-error" role="alert" className="-mt-3 text-side text-crit empty:hidden">{error}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onCancel}>{t('cancel')}</Button>
          <Button size="lg" type="submit" variant={danger ? 'danger' : 'primary'} busy={busy} disabled={textMissing}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
