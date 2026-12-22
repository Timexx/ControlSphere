'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import type { AuditEntry } from '@/types/audit'
import { sentenceOf } from './audit-text'

export function useAuditText() {
  const t = useTranslations('auditLogs')

  const parts = (entry: AuditEntry) => {
    const sentence = sentenceOf(entry)
    return {
      sentence,
      values: {
        user: sentence.user ?? t('actor.gone'),
        target: sentence.target ?? t('actor.noTarget'),
        action: sentence.action,
        machine: entry.machine?.hostname ?? t('actor.someMachine'),
      },
    }
  }

  return {
    rich(entry: AuditEntry, machine: (chunks: ReactNode) => ReactNode) {
      const { sentence, values } = parts(entry)
      return { sentence, text: t.rich(`entry.${sentence.key}`, { ...values, m: machine }) }
    },
    plain(entry: AuditEntry): string {
      const { sentence, values } = parts(entry)
      const text = t.markup(`entry.${sentence.key}`, { ...values, m: (chunks) => chunks })
      return !sentence.namesMachine && entry.machine ? `${text} · ${entry.machine.hostname}` : text
    },
  }
}
