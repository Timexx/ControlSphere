'use client'

import { useTranslations } from 'next-intl'
import Segmented from '@/components/ui/Segmented'
import TextField from '@/components/ui/TextField'
import { LIMITS, type FieldError, type FormState, type NumberField } from './form'
import type { JobMode } from './types'

interface Props {
  form: FormState
  errors: Partial<Record<NumberField, FieldError>>
  onChange(patch: Partial<FormState>): void
}

export default function StrategyFields({ form, errors, onChange }: Props) {
  const t = useTranslations('bulkManagement.strategy')

  const field = (name: NumberField) => {
    const { min, max } = LIMITS[name]
    const error = errors[name]
    const open = max === Number.MAX_SAFE_INTEGER
    return (
      <TextField
        key={name}
        label={t(`${name}.label`)}
        hint={t(`${name}.hint`)}
        inputMode="numeric"
        autoComplete="off"
        value={form[name]}
        error={error === 'empty' ? t('empty') : error ? (open ? t('atLeast', { min }) : t('between', { min, max })) : undefined}
        onChange={(event) => onChange({ [name]: event.target.value })}
      />
    )
  }

  return (
    <div className="min-w-0">
      <p className="mb-[7px] text-[14px] font-medium">{t('label')}</p>
      <Segmented<JobMode>
        label={t('label')}
        full
        options={[{ value: 'rolling', label: t('rolling') }, { value: 'parallel', label: t('parallel') }]}
        value={form.mode}
        onChange={(mode) => onChange({ mode })}
      />
      <p className="mt-2 text-side text-mut">{form.mode === 'rolling' ? t('rollingHint') : t('parallelHint')}</p>
      <div className="mt-3.5 grid items-start gap-3 page-md:grid-cols-2">
        {form.mode === 'rolling' && (['batchSize', 'waitSeconds', 'stopOnFailurePercent'] as const).map(field)}
        {field('concurrency')}
        {field('timeoutMinutes')}
      </div>
    </div>
  )
}
