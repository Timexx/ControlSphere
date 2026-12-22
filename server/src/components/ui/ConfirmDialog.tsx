'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, type LucideIcon } from 'lucide-react'
import Button from './Button'
import DialogFrame from './DialogFrame'
import TextField from './TextField'

export type Fact = { icon: LucideIcon; text: ReactNode }

type ConfirmDialogProps = {
  open: boolean
  onClose(): void
  onConfirm(): void | Promise<void>
  title: string
  facts?: Fact[]
  confirmLabel: string
  danger?: boolean
  requireText?: string
}

export default function ConfirmDialog({ open, onClose, onConfirm, title, facts, confirmLabel, danger, requireText }: ConfirmDialogProps) {
  const t = useTranslations('ui')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  // Counts openings: a result that arrives after the dialog was closed from outside is dropped
  const run = useRef(0)
  const running = useRef(false)
  const blocked = requireText !== undefined && typed !== requireText

  useEffect(() => {
    if (open) return
    run.current += 1
    running.current = false
    setTyped('')
    setBusy(false)
    setError(null)
  }, [open])

  // The button lost focus while it was disabled
  useEffect(() => {
    if (error) confirmRef.current?.focus()
  }, [error])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    // the dialog may be rendered inside another form
    event.stopPropagation()
    if (blocked || running.current) return
    const current = run.current
    running.current = true
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      if (current !== run.current) return
      running.current = false
      setBusy(false)
      onClose()
    } catch (reason) {
      if (current !== run.current) return
      running.current = false
      setBusy(false)
      setError(reason instanceof Error && reason.message ? reason.message : t('failed'))
    }
  }

  return (
    <DialogFrame open={open} onClose={onClose} title={title} locked={busy}>
      <form onSubmit={submit} className="grid gap-[18px]">
        {facts && facts.length > 0 && (
          <ul className="grid gap-[9px] text-[14.5px]">
            {facts.map(({ icon: Icon, text }, index) => (
              <li key={index} className="flex gap-2.5">
                <Icon size={18} className="mt-0.5 flex-none text-mut" aria-hidden />
                <span className="min-w-0 break-words">{text}</span>
              </li>
            ))}
          </ul>
        )}
        {requireText !== undefined && (
          <TextField
            label={t('typeToConfirm', { text: requireText })}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            readOnly={busy}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        )}
        {error && (
          <p role="alert" className="flex gap-[7px] text-[14px] text-crit">
            <AlertCircle size={16} className="mt-0.5 flex-none" aria-hidden />
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose} disabled={busy}>{t('cancel')}</Button>
          <Button
            ref={confirmRef}
            type="submit"
            size="lg"
            variant={danger ? 'danger' : 'primary'}
            busy={busy}
            disabled={blocked}
            className="h-auto min-h-[50px] whitespace-normal py-2 text-center"
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
