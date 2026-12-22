'use client'

import { useTranslations } from 'next-intl'
import Badge from '@/components/ui/Badge'
import Card from '@/components/ui/Card'
import Disclosure from '@/components/ui/Disclosure'
import Switch from '@/components/ui/Switch'
import TextField from '@/components/ui/TextField'
import type { FormState } from './form'
import SettingRow from './SettingRow'
import type { ServerState } from './summary'
import { useFieldError } from './useFieldError'
import type { Errors } from './validate'

type Props = {
  form: FormState
  stored: boolean
  state: ServerState
  errors: Errors
  open: boolean
  onToggle(): void
  onChange(patch: Partial<FormState>): void
}

const tones = { ready: 'ok', failing: 'crit', missing: 'warn' } as const

export default function MailServerCard({ form, stored, state, errors, open, onToggle, onChange }: Props) {
  const t = useTranslations('notifications.server')
  const errorText = useFieldError()

  return (
    <Card>
      <Disclosure
        head={<b className="text-section font-medium text-ink">{t('title')}</b>}
        aside={<Badge tone={tones[state]}>{t(`state.${state}`)}</Badge>}
        open={open}
        onToggle={onToggle}
      >
        <div className="grid w-full min-w-0 gap-3.5">
          <p className="text-side text-mut">{t('description')}</p>
          <TextField
            label={t('host')} mono autoCapitalize="off" autoComplete="off" spellCheck={false}
            placeholder="smtp.example.com"
            error={errorText(errors.host)}
            value={form.host}
            onChange={(event) => onChange({ host: event.target.value })}
          />
          <TextField
            label={t('port')} type="number" min={1} max={65535} inputMode="numeric"
            error={errorText(errors.port)}
            value={form.port}
            onChange={(event) => onChange({ port: event.target.value })}
          />
          <TextField
            label={t('username')} autoCapitalize="off" autoComplete="off" spellCheck={false}
            value={form.username}
            onChange={(event) => onChange({ username: event.target.value })}
          />
          <TextField
            label={t('password')} type="password" autoComplete="new-password"
            hint={stored ? t('passwordStored') : t('passwordNone')}
            value={form.password}
            onChange={(event) => onChange({ password: event.target.value })}
          />
          <TextField
            label={t('fromEmail')} type="email" autoCapitalize="off" autoComplete="off"
            placeholder="controlsphere@example.com"
            error={errorText(errors.fromEmail)}
            value={form.fromEmail}
            onChange={(event) => onChange({ fromEmail: event.target.value })}
          />
          <TextField
            label={t('fromName')} autoComplete="off"
            value={form.fromName}
            onChange={(event) => onChange({ fromName: event.target.value })}
          />
          <div>
            <SettingRow title={t('tls')}>
              <Switch label={t('tls')} checked={form.tls} onChange={(tls) => onChange({ tls })} />
            </SettingRow>
            <SettingRow title={t('verifyCert')} text={form.verifyCert ? undefined : t('verifyOff')}>
              <Switch label={t('verifyCert')} checked={form.verifyCert} onChange={(verifyCert) => onChange({ verifyCert })} />
            </SettingRow>
          </div>
        </div>
      </Disclosure>
    </Card>
  )
}
