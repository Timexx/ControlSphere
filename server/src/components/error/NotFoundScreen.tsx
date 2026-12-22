'use client'

import { useTranslations } from 'next-intl'
import { SearchX } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'

export default function NotFoundScreen() {
  const t = useTranslations('errorPages')
  return (
    <div className="mt-6">
      <EmptyState heading icon={SearchX} title={t('notFound.title')} text={t('notFound.text')}>
        <ButtonLink href="/" variant="primary">{t('home')}</ButtonLink>
      </EmptyState>
    </div>
  )
}
