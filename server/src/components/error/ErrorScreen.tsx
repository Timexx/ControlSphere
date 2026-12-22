'use client'

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, RefreshCw } from 'lucide-react'
import Button, { ButtonLink } from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'

export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset(): void }) {
  const t = useTranslations('errorPages')

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div role="alert" className="mt-6">
      <EmptyState heading icon={AlertCircle} title={t('error.title')} text={t('error.text')}>
        <Button variant="primary" icon={RefreshCw} onClick={reset}>{t('error.retry')}</Button>
        <ButtonLink href="/">{t('home')}</ButtonLink>
        {error.digest && (
          <p className="w-full text-side text-mut [overflow-wrap:anywhere]">{t('error.reference', { digest: error.digest })}</p>
        )}
      </EmptyState>
    </div>
  )
}
