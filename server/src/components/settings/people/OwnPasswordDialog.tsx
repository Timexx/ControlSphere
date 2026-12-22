'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Copy, Eye, EyeOff } from 'lucide-react'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import IconButton from '@/components/ui/IconButton'
import TextButton from '@/components/ui/TextButton'
import TextField from '@/components/ui/TextField'
import { copyText } from '@/components/ui/copy'
import { useToast } from '@/components/ui/Toast'
import { request } from '@/lib/request'
import { MAX_PASSWORD, MIN_PASSWORD, passwordProblem, suggestPassword, type PasswordProblem } from './people'
import { jsonBody, useErrorText } from './useErrorText'

export default function OwnPasswordDialog({ userId, onClose }: { userId: string; onClose(): void }) {
  const t = useTranslations('userManagement')
  const toast = useToast()
  const errorText = useErrorText()
  const form = useRef<HTMLFormElement>(null)
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<PasswordProblem | null>(null)
  const [error, setError] = useState<string>()
  const rule = { min: MIN_PASSWORD, max: MAX_PASSWORD }

  const suggest = () => {
    const next = suggestPassword()
    setPassword(next)
    setRepeated(next)
    setVisible(true)
    setProblem(null)
  }

  const copy = async () => {
    if (!form.current) return
    const ok = await copyText(password, form.current)
    toast(t(ok ? 'own.copied' : 'own.copyFailed'), { tone: ok ? 'ok' : 'crit' })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const invalid = passwordProblem(password, repeated)
    setProblem(invalid)
    if (invalid) return
    setBusy(true)
    setError(undefined)
    try {
      await request(`/api/admin/users/${userId}/reset-password`, jsonBody('POST', { password }))
      toast(t('own.done'), { tone: 'ok' })
      onClose()
    } catch (reason) {
      setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} title={t('own.title')} description={t('own.description')}>
      <form ref={form} onSubmit={submit} noValidate className="grid gap-[18px]">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <TextField
            label={t('own.password')}
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setProblem(null)
            }}
            hint={t('own.rule', rule)}
            error={problem === 'short' || problem === 'long' ? t('own.rule', rule) : undefined}
            autoComplete="new-password"
            spellCheck={false}
            autoFocus
          />
          <IconButton
            label={t(visible ? 'own.hide' : 'own.show')}
            icon={visible ? EyeOff : Eye}
            pressed={visible}
            onClick={() => setVisible(!visible)}
            className="mt-[29px]"
          />
        </div>
        <TextField
          label={t('own.repeat')}
          type={visible ? 'text' : 'password'}
          value={repeated}
          onChange={(event) => {
            setRepeated(event.target.value)
            setProblem(null)
          }}
          error={problem === 'mismatch' ? t('own.mismatch') : undefined}
          autoComplete="new-password"
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TextButton onClick={suggest}>{t('own.suggest')}</TextButton>
          {password && <Button icon={Copy} onClick={copy}>{t('own.copy')}</Button>}
        </div>
        <p role="alert" className="text-side text-crit empty:hidden">{error}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose}>{t('cancel')}</Button>
          <Button size="lg" type="submit" variant="primary" busy={busy}>{t('own.submit')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
