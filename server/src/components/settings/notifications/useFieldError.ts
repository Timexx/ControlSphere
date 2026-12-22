'use client'

import { useTranslations } from 'next-intl'
import type { FieldError } from './validate'

export function useFieldError() {
  const t = useTranslations('notifications.invalid')
  return (error: FieldError | undefined) => (error ? t(error.problem, { value: error.value ?? '' }) : undefined)
}
