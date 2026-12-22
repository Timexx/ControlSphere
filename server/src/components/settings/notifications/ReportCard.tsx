'use client'

import { useId } from 'react'
import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Card from '@/components/ui/Card'
import Switch from '@/components/ui/Switch'
import TextField from '@/components/ui/TextField'
import { cn } from '@/lib/utils'
import { WEEKDAYS, type FormState } from './form'
import SettingRow from './SettingRow'
import { useFieldError } from './useFieldError'
import type { Errors } from './validate'

type Props = { form: FormState; errors: Errors; onChange(patch: Partial<FormState>): void }

export default function ReportCard({ form, errors, onChange }: Props) {
  const t = useTranslations('notifications.report')
  const errorText = useFieldError()
  const daysId = useId()
  const toggle = (day: number) =>
    onChange({ days: form.days.includes(day) ? form.days.filter((d) => d !== day) : [...form.days, day] })

  return (
    <Card title={t('title')}>
      <SettingRow title={t('enabled')} text={t('enabledHint')}>
        <Switch label={t('enabled')} checked={form.digestEnabled} onChange={(digestEnabled) => onChange({ digestEnabled })} />
      </SettingRow>
      {(form.digestEnabled || errors.time) && (
        <div className="grid gap-3.5 pt-1">
          <TextField
            label={t('time')}
            hint={t('serverTime')}
            error={errorText(errors.time)}
            type="time"
            value={form.time}
            onChange={(event) => onChange({ time: event.target.value })}
          />
          <div>
            <p id={daysId} className="mb-[7px] text-[14px] font-medium">{t('days')}</p>
            <div role="group" aria-labelledby={daysId} className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map(({ key, value }) => {
                const active = form.days.includes(value)
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggle(value)}
                    className={cn(
                      'inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-control px-2 text-side font-medium min-[600px]:h-9',
                      active ? 'bg-btn text-onbtn' : 'bg-up2 text-mut hover:text-ink',
                    )}
                  >
                    {active && <Check size={14} aria-hidden />}
                    {t(`weekdays.${key}`)}
                  </button>
                )
              })}
            </div>
            {errors.days && <p role="alert" className="mt-[7px] text-[14px] text-crit">{errorText(errors.days)}</p>}
          </div>
        </div>
      )}
    </Card>
  )
}
