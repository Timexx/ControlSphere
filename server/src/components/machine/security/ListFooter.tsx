'use client'

import { useTranslations } from 'next-intl'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'

type ListFooterProps = {
  list: { loading: boolean; failed: boolean; next: string | null; loadMore(): void; retry(): void }
  /** Nothing to show yet */
  empty: boolean
}

export default function ListFooter({ list, empty }: ListFooterProps) {
  const t = useTranslations('machineSecurity')
  if (list.failed) return <ErrorState text={t('loadFailed')} onRetry={list.retry} />
  if (list.loading && empty) {
    return (
      <div className="grid w-full gap-2 py-3">
        <Skeleton className="w-3/4" />
        <Skeleton className="w-1/2" />
        <span role="status" className="sr-only">{t('loading')}</span>
      </div>
    )
  }
  if (list.next === null) return null
  return (
    <TextButton onClick={list.loadMore} disabled={list.loading}>
      {list.loading ? t('loading') : t('loadMore')}
    </TextButton>
  )
}
