'use client'

import { useTranslations } from 'next-intl'
import Skeleton from '@/components/ui/Skeleton'

export default function AuditSkeleton() {
  const t = useTranslations('auditLogs')
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">{t('loading')}</span>
      {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-9 w-full" />)}
    </div>
  )
}
