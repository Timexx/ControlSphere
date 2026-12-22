'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Copy } from 'lucide-react'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import IconButton from '@/components/ui/IconButton'
import TextField from '@/components/ui/TextField'
import { copyText } from '@/components/ui/copy'
import { useToast } from '@/components/ui/Toast'
import { HttpError, request } from '@/lib/request'
import { addressProblem, normalizeAddress, saveProblem, type SaveProblem } from './server-url'

type Props = {
  /** Null if no address is saved yet */
  current: string | null
  detected: string | null
  onSaved(address: string): void
}

export default function ServerAddressCard({ current, detected, onSaved }: Props) {
  const t = useTranslations('settings.general')
  const toast = useToast()
  const card = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [problem, setProblem] = useState<SaveProblem | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)

  const value = draft ?? current ?? ''
  const unchanged = current !== null && normalizeAddress(value) === current

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const edit = (next: string) => {
    setDraft(next)
    setProblem(null)
    setSaved(false)
  }

  const copy = async () => {
    if (!current || !card.current) return
    const ok = await copyText(current, card.current)
    setCopied(ok)
    if (!ok) toast(t('copyFailed'), { tone: 'crit' })
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || unchanged) return
    const invalid = addressProblem(value)
    if (invalid) return setProblem(invalid)
    setSaving(true)
    setProblem(null)
    try {
      const data = await request<{ serverUrl: string }>('/api/server-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverUrl: normalizeAddress(value) }),
      })
      setDraft(null)
      setSaved(true)
      onSaved(data.serverUrl)
      toast(t('saved'), { tone: 'ok' })
    } catch (error) {
      setProblem(error instanceof HttpError ? saveProblem(error.status, error.code) : 'failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title={t('title')}>
      <div ref={card} className="grid gap-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-side text-mut">{t('current')}</p>
            <p className={current ? 'font-mono text-code text-ink [overflow-wrap:anywhere]' : 'text-body text-ink'}>
              {current ?? t('none')}
            </p>
          </div>
          {current && <IconButton label={t('copy')} icon={copied ? Check : Copy} onClick={copy} />}
          <span role="status" className="sr-only">{copied ? t('copied') : ''}</span>
        </div>

        {detected && normalizeAddress(detected) !== current && (
          <div className="flex flex-wrap items-center gap-3 border-t border-edge pt-4">
            <div className="min-w-0 flex-1">
              <p className="text-side text-mut">{t('detected')}</p>
              <p className="font-mono text-code text-ink [overflow-wrap:anywhere]">{detected}</p>
            </div>
            <Button onClick={() => edit(detected)}>{t('useDetected')}</Button>
          </div>
        )}

        <form onSubmit={save} noValidate className="grid gap-3 border-t border-edge pt-4">
          <TextField
            label={t('field')}
            type="url"
            inputMode="url"
            mono
            value={value}
            onChange={(event) => edit(event.target.value)}
            placeholder={t('placeholder')}
            hint={t('hint')}
            error={problem ? t(`problem.${problem}`) : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" busy={saving} disabled={unchanged || !value.trim()}>
              {t('save')}
            </Button>
            <p role="status" className="flex items-center gap-1.5 text-side text-ok empty:hidden">
              {saved && <><Check size={16} aria-hidden />{t('saved')}</>}
            </p>
          </div>
        </form>
      </div>
    </Card>
  )
}
