'use client'

import { useTranslations } from 'next-intl'
import { AlertCircle, RefreshCw } from 'lucide-react'
import Button from './Button'

export default function ErrorState({ text, onRetry }: { text: string; onRetry?(): void }) {
  const t = useTranslations('ui')
  return (
    <div className="flex flex-wrap items-center gap-3 py-2">
      <p role="alert" className="flex min-w-0 items-start gap-2.5 text-body text-ink">
        <AlertCircle size={20} className="flex-none text-crit" aria-hidden />
        {text}
      </p>
      {onRetry && <Button icon={RefreshCw} onClick={() => onRetry()}>{t('retry')}</Button>}
    </div>
  )
}
