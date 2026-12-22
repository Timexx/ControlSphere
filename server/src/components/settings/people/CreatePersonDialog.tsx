'use client'

import { useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import type { UserRole } from '@/lib/authorization'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import TextField from '@/components/ui/TextField'
import { HttpError, request } from '@/lib/request'
import { peopleError } from './errors'
import { MIN_USERNAME } from './people'
import RolePicker from './RolePicker'
import { jsonBody, useErrorText } from './useErrorText'

type Props = {
  onClose(): void
  onCreated(username: string, password: string): void
}

export default function CreatePersonDialog({ onClose, onCreated }: Props) {
  const t = useTranslations('userManagement')
  const errorText = useErrorText()
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<UserRole>('user')
  const [busy, setBusy] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [error, setError] = useState<string>()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (username.trim().length < MIN_USERNAME) return setNameError(t('errors.nameShort'))
    setBusy(true)
    setError(undefined)
    try {
      const data = await request<{ user: { username: string }; generatedPassword: string }>(
        '/api/admin/users',
        jsonBody('POST', { username: username.trim(), role }),
      )
      onCreated(data.user.username, data.generatedPassword)
    } catch (reason) {
      const code = reason instanceof HttpError ? peopleError(reason.status, reason.code) : 'failed'
      if (code === 'nameTaken' || code === 'nameShort') setNameError(errorText(reason))
      else setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} title={t('create.title')} description={t('create.description')}>
      <form onSubmit={submit} noValidate className="grid gap-[18px]">
        <TextField
          label={t('username')}
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setNameError(undefined)
          }}
          hint={t('create.usernameRule', { min: MIN_USERNAME })}
          error={nameError}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
        />
        <RolePicker value={role} onChange={setRole} />
        {role === 'admin' && <p className="text-side text-warn">{t('create.adminWarning')}</p>}
        <p role="alert" className="text-side text-crit empty:hidden">{error}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose}>{t('cancel')}</Button>
          <Button size="lg" type="submit" variant="primary" busy={busy}>{t('create.submit')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
