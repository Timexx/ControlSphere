'use client'

import { useTranslations } from 'next-intl'
import { AlertTriangle } from 'lucide-react'
import Card from '@/components/ui/Card'
import RowList from '@/components/ui/RowList'
import Select from '@/components/ui/Select'
import { NOTIFICATION_EVENTS, type NotificationMode } from '@/lib/email-templates'
import { CATEGORIES, EVENT_KEYS, modeOf, type FormState } from './form'
import { unsentCount } from './summary'

export default function EventsCard({ form, onChange }: { form: FormState; onChange(patch: Partial<FormState>): void }) {
  const t = useTranslations('notifications.events')
  const unsent = unsentCount(form)

  return (
    <Card title={t('title')}>
      <p className="text-side text-mut">{t('description')}</p>
      {unsent > 0 && (
        <p role="status" className="mt-3 flex gap-2.5 text-[14.5px]">
          <AlertTriangle size={18} className="mt-0.5 flex-none text-warn" aria-hidden />
          {t('unsent', { count: unsent })}
        </p>
      )}
      {CATEGORIES.map((category) => (
        <div key={category} className="mt-4">
          <h3 className="text-side font-medium text-mut">{t(`categories.${category}`)}</h3>
          <RowList>
            {EVENT_KEYS.filter((key) => NOTIFICATION_EVENTS[key].category === category).map((key) => (
              <div key={key} className="grid items-center gap-x-3.5 gap-y-2 py-3 page-md:grid-cols-[minmax(0,1fr)_160px]">
                <div className="min-w-0">
                  <p className="text-body text-ink">{t(`items.${key}`)}</p>
                  <p className="text-side text-mut">{t(`descriptions.${key}`)}</p>
                </div>
                <Select
                  label={t('modeFor', { event: t(`items.${key}`) })}
                  hideLabel
                  value={modeOf(form.events, key)}
                  onChange={(event) => onChange({ events: { ...form.events, [key]: event.target.value as NotificationMode } })}
                  options={NOTIFICATION_EVENTS[key].allowedModes.map((mode) => ({ value: mode, label: t(`modes.${mode}`) }))}
                />
              </div>
            ))}
          </RowList>
        </div>
      ))}
    </Card>
  )
}
