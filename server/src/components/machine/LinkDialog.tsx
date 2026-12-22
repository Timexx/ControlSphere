'use client'

import { useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import TextField from '@/components/ui/TextField'
import { linkHost, linkName, normalizeLinkUrl } from './link-name'
import type { LinkValues } from './links-api'
import type { MachineLink } from './types'

interface Props {
  hostname: string
  /** null: a new link */
  link: MachineLink | null
  suggestions: string[]
  onSave(values: LinkValues): Promise<void>
  onRemove(link: MachineLink): Promise<void>
  onClose(): void
}

export default function LinkDialog({ hostname, link, suggestions, onSave, onRemove, onClose }: Props) {
  const t = useTranslations('machinePage.links')
  const [url, setUrl] = useState(link?.url ?? '')
  const [name, setName] = useState(link?.title ?? '')
  // Once the user typed a name, the address no longer overwrites it
  const [ownName, setOwnName] = useState(link !== null)
  const [urlError, setUrlError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const changeUrl = (value: string) => {
    setUrl(value)
    setUrlError(undefined)
    if (!ownName) setName(/\w\.\w|:\d/.test(value) ? linkName(value) : '')
  }

  const perform = async (task: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    try {
      await task()
      onClose()
    } catch {
      setError(t('failed'))
      setBusy(false)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const address = normalizeLinkUrl(url)
    if (!address) {
      setUrlError(t('invalid'))
      return
    }
    void perform(() => onSave({ url: address, title: name.trim() || linkName(address) }))
  }

  return (
    <Dialog open onClose={onClose} title={link ? t('editTitle') : t('addTitle', { name: hostname })}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {suggestions.length > 0 && (
          <div>
            <p className="mb-1.5 text-side font-medium">{t('suggestions')}</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="min-h-11 rounded-control bg-up2 px-3 font-mono text-side min-[600px]:min-h-9"
                  onClick={() => changeUrl(suggestion)}
                >
                  {linkHost(suggestion)}
                </button>
              ))}
            </div>
          </div>
        )}
        <TextField
          label={t('address')}
          error={urlError}
          autoFocus
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          placeholder="https://"
          value={url}
          onChange={(event) => changeUrl(event.target.value)}
        />
        <TextField
          label={t('name')}
          autoComplete="off"
          placeholder={t('nameHint')}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setOwnName(event.target.value !== '')
          }}
        />
        {error && <p role="alert" className="text-side text-crit">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" variant="primary" size="lg" busy={busy}>{link ? t('save') : t('submit')}</Button>
        </div>
        {link && (
          <Button variant="ghost" icon={Trash2} disabled={busy} onClick={() => void perform(() => onRemove(link))}>
            {t('remove')}
          </Button>
        )}
      </form>
    </Dialog>
  )
}
