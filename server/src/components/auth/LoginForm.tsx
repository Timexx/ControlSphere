'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import TextField from '@/components/ui/TextField'
import { PASSWORD_MIN } from '@/lib/password-rule'
import { accountLanguage, checkCredentials, loginError, setupError, type AuthError, type Credentials } from './logic'
import PasswordField from './PasswordField'

const EMPTY: Credentials = { username: '', password: '', confirmPassword: '' }

/** Sign in, or with `setup` the creation of the first account. */
export default function LoginForm({ setup }: { setup: boolean }) {
  const t = useTranslations('login')
  const router = useRouter()
  const [values, setValues] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AuthError | null>(null)
  const sending = useRef(false)
  const password = useRef<HTMLInputElement>(null)

  const change = (name: keyof Credentials, value: string) => {
    setValues((current) => ({ ...current, [name]: value }))
    setError(null)
  }

  const fail = (next: AuthError) => {
    sending.current = false
    setBusy(false)
    setError(next)
    setValues((current) => ({ ...current, password: '', confirmPassword: '' }))
    password.current?.focus()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending.current) return
    const invalid = checkCredentials(values, setup)
    // Nothing is thrown away while a field is still empty
    if (invalid?.key === 'missing') return setError(invalid)
    if (invalid) return fail(invalid)

    sending.current = true
    setBusy(true)
    setError(null)
    let res: Response
    let body: unknown
    try {
      res = await fetch(setup ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: values.username, password: values.password }),
      })
      body = await res.json().catch(() => null)
    } catch {
      return fail({ key: 'unreachable' })
    }
    if (!res.ok) return fail(setup ? setupError(res.status, body) : loginError(res.status, body))
    // A success without a readable answer is not one (e.g. a captive portal)
    if (body === null) return fail({ key: setup ? 'setupFailed' : 'loginFailed' })

    // The form stays busy until the next page takes over
    const language = accountLanguage(body)
    if (language) {
      document.cookie = `NEXT_LOCALE=${language}; path=/`
    }
    router.push(language ? '/' : '/language-setup')
    router.refresh()
  }

  const describedBy = error ? 'auth-error' : undefined

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-4 rounded-card bg-up p-5">
      <TextField
        label={t('username')}
        name="username"
        value={values.username}
        onChange={(event) => change('username', event.target.value)}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        autoFocus
      />
      <PasswordField
        ref={password}
        label={t('password')}
        name="password"
        value={values.password}
        onChange={(event) => change('password', event.target.value)}
        autoComplete={setup ? 'new-password' : 'current-password'}
        aria-describedby={describedBy}
        hint={setup ? t('passwordHint', { min: PASSWORD_MIN }) : undefined}
        required
      />
      {setup && (
        <PasswordField
          label={t('confirmPassword')}
          name="confirmPassword"
          value={values.confirmPassword}
          onChange={(event) => change('confirmPassword', event.target.value)}
          autoComplete="new-password"
          aria-describedby={describedBy}
          required
        />
      )}
      <p id="auth-error" role="alert" className="text-[14px] text-crit empty:hidden">
        {error && t(`errors.${error.key}`, { seconds: error.seconds ?? 0, min: PASSWORD_MIN })}
      </p>
      <Button type="submit" variant="primary" size="lg" busy={busy} full>
        {setup ? t('submitSetup') : t('submit')}
      </Button>
    </form>
  )
}
