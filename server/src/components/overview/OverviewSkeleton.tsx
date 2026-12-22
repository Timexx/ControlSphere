'use client'

import { useTranslations } from 'next-intl'
import Skeleton from '@/components/ui/Skeleton'

export default function OverviewSkeleton() {
  const t = useTranslations('overview')
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{t('loading')}</span>
      <div className="space-y-3">
        <Skeleton className="h-10 w-4/5 max-w-xl" />
        <Skeleton className="h-10 w-3/5 max-w-md" />
      </div>
      <div className="grid gap-2 page-md:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[72px] rounded-2xl" />)}
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-9 w-full" />)}
      </div>
    </div>
  )
}
