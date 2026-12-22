'use client'

import { useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { HttpError } from '@/lib/request'
import { peopleError } from './errors'

export function useErrorText() {
  const t = useTranslations('userManagement.errors')
  return useCallback(
    (error: unknown) => t(error instanceof HttpError ? peopleError(error.status, error.code) : 'failed'),
    [t],
  )
}

export const jsonBody = (method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
