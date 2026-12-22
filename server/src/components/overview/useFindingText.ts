'use client'

import { useTranslations } from 'next-intl'
import { parseEventMessage } from '@/components/machine/security/event-text'
import type { Finding } from '@/types/overview'

/** Title and reason of a finding, in the words of the machine page. */
export function useFindingText() {
  const t = useTranslations('machineSecurity.events')

  return ({ type, message }: Finding): { title: string; why: string | null } => {
    const { kind, values } = parseEventMessage(type, message)
    return kind === 'unknown' ? { title: message, why: null } : { title: t(`title.${kind}`, values), why: t(`why.${kind}`) }
  }
}
