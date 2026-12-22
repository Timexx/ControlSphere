'use client'

import { useTranslations } from 'next-intl'
import Skeleton from '@/components/ui/Skeleton'

export default function Loading() {
  const t = useTranslations('errorPages')
  return (
    <div role="status" className="mt-6 space-y-6">
      <span className="sr-only">{t('loading')}</span>
      <div className="space-y-3">
        <Skeleton className="h-10 w-4/5 max-w-xl" />
        <Skeleton className="h-10 w-3/5 max-w-md" />
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-9 w-full" />)}
      </div>
    </div>
  )
}
