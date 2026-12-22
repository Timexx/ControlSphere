'use client'

import { useTranslations } from 'next-intl'
import { buildHeadline, type OverviewMachine } from './situation'
import type { Situation } from '@/types/overview'

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function useHeadlineText(machines: OverviewMachine[], situation: Situation | null) {
  const t = useTranslations('overview.headline')
  const { first, quiet, offline } = buildHeadline(machines, situation)
  const word = (count: number) => (count <= 12 ? t(`number.n${count}`) : String(count))

  const parts: string[] = []
  if (quiet) parts.push(t('quiet', { count: quiet, word: word(quiet) }))
  if (offline) parts.push(t('offline', { count: offline, word: word(offline) }))

  return {
    title: capitalise(t(first.key, { count: first.count, word: word(first.count) })),
    detail: parts.length ? `${capitalise(parts.join(', '))}.` : undefined,
  }
}
