'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import AuthShell from '@/components/auth/AuthShell'
import { isServerUrl, serverSaveError, type ServerSaveErrorKey } from '@/components/auth/logic'
import Button from '@/components/ui/Button'
import TextButton from '@/components/ui/TextButton'
import TextField from '@/components/ui/TextField'

export default function ServerSetupPage() {
  const t = useTranslations('serverSetup')
  const [serverUrl, setServerUrl] = useState('')
  const [detected, setDetected] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<ServerSaveErrorKey | null>(null)
  const sending = useRef(false)

  useEffect(() => {
    fetch('/api/server-info')
      .then(async (res) => {
        // A failed answer carries a made-up localhost address
        if (!res.ok) return
        const data = await res.json()
        const url: string = data.url || ''
        setDetected(url)
        // Only pre-fill if no value was typed yet
        setServerUrl((current) => current || url)
      })
      .catch(() => {})
  }, [])

  const fail = (key: ServerSaveErrorKey) => {
    sending.current = false
    setSaving(false)
    setError(key)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (sending.current || !isServerUrl(serverUrl)) return
    sending.current = true
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/server-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverUrl }),
      })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const data = await res.json().catch(() => null)
      if (!res.ok || data === null) return fail(serverSaveError(res.status))
      setSaving(false)
      setSaved(true)
      setTimeout(() => window.location.replace('/'), 1200)
    } catch {
      fail('unreachable')
    }
  }

  return (
    <AuthShell title={t('title')} intro={t('intro')}>
      <form onSubmit={save} noValidate className="grid gap-4 rounded-card bg-up p-5">
        <TextField
          label={t('label')}
          type="url"
          value={serverUrl}
          onChange={(event) => {
            setServerUrl(event.target.value)
            setError(null)
          }}
          hint={t('hint')}
          mono
          autoComplete="off"
          spellCheck={false}
          aria-describedby={error ? 'server-error' : undefined}
        />
        {detected && detected !== serverUrl && (
          <p className="text-side text-mut [overflow-wrap:anywhere]">
            {t('detected')}{' '}
            <TextButton onClick={() => setServerUrl(detected)}>
              {t('useDetected', { url: detected })}
            </TextButton>
          </p>
        )}
        <p id="server-error" role="alert" className="text-[14px] text-crit empty:hidden">
          {error && t(`errors.${error}`)}
        </p>
        <p role="status" className="text-[14px] empty:hidden">{saved && t('saved')}</p>
        <Button type="submit" variant="primary" size="lg" busy={saving} disabled={saved || !isServerUrl(serverUrl)} full>
          {t('save')}
        </Button>
      </form>
      <p className="mt-4 text-side text-mut">{t('later')}</p>
    </AuthShell>
  )
}
