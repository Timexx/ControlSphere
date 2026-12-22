'use client'

import { useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import Switch from '@/components/ui/Switch'
import TextField from '@/components/ui/TextField'
import type { FormState } from './form'
import SettingRow from './SettingRow'
import TestMail from './TestMail'
import { useFieldError } from './useFieldError'
import type { Errors } from './validate'

type Props = {
  form: FormState
  stored: boolean
  errors: Errors
  onChange(patch: Partial<FormState>): void
  onInvalid(errors: Errors): void
  onTested(): void
}

export default function RecipientsCard({ form, stored, errors, onChange, onInvalid, onTested }: Props) {
  const t = useTranslations('notifications.who')
  const errorText = useFieldError()

  return (
    <Card title={t('title')}>
      <SettingRow title={t('enabled')} text={t('enabledHint')}>
        <Switch label={t('enabled')} checked={form.enabled} onChange={(enabled) => onChange({ enabled })} />
      </SettingRow>
      <TextField
        label={t('recipients')}
        hint={t('recipientsHint')}
        error={errorText(errors.recipients)}
        value={form.recipients}
        onChange={(event) => onChange({ recipients: event.target.value })}
        inputMode="email"
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
        className="mt-2"
      />
      <TestMail form={form} stored={stored} onInvalid={onInvalid} onTested={onTested} />
    </Card>
  )
}
