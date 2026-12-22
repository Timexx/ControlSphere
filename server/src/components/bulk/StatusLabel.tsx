'use client'

import { Ban, Check, Clock, Loader2, SkipForward, X, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import type { ExecutionStatus } from './types'

const LOOK: Record<ExecutionStatus, { icon: LucideIcon; color: string }> = {
  PENDING: { icon: Clock, color: 'text-mut' },
  RUNNING: { icon: Loader2, color: 'text-ink' },
  SUCCESS: { icon: Check, color: 'text-ok' },
  FAILED: { icon: X, color: 'text-crit' },
  ABORTED: { icon: Ban, color: 'text-warn' },
  SKIPPED: { icon: SkipForward, color: 'text-mut' },
}

export default function StatusLabel({ status }: { status: ExecutionStatus }) {
  const t = useTranslations('bulkManagement.status')
  const { icon: Icon, color } = LOOK[status] ?? LOOK.PENDING
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-side', color)}>
      <Icon size={16} aria-hidden className={cn('flex-none', status === 'RUNNING' && 'animate-spin')} />
      {t(status)}
    </span>
  )
}
