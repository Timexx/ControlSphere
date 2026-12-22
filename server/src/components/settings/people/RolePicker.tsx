'use client'

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import type { UserRole } from '@/lib/authorization'
import { ROLES } from './people'

export default function RolePicker({ value, onChange }: { value: UserRole; onChange(role: UserRole): void }) {
  const t = useTranslations('userManagement')
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-[7px] text-[14px] font-medium">{t('roleLabel')}</legend>
      <div className="grid gap-2">
        {ROLES.map((role) => (
          <label key={role} className="flex cursor-pointer gap-3 rounded-control bg-up2 px-3.5 py-3">
            <input
              type="radio"
              name={name}
              checked={value === role}
              onChange={() => onChange(role)}
              className="mt-0.5 h-5 w-5 flex-none accent-[var(--ink)]"
            />
            <span className="min-w-0">
              <span className="block text-body font-medium">{t(`roles.${role}`)}</span>
              <span className="block text-side text-mut">{t(`roleDescriptions.${role}`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
