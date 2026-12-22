'use client'

import { useTranslations } from 'next-intl'

/** Rounded percent; a dash when unknown. */
export function usePercent() {
  const t = useTranslations('overview')
  return (value: number | null | undefined) =>
    value == null ? '–' : t('percent', { value: Math.round(value) })
}
