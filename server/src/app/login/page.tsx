'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import AuthShell from '@/components/auth/AuthShell'
import LoginForm from '@/components/auth/LoginForm'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'

export default function LoginPage() {
  const t = useTranslations('login')
  const [isSetup, setIsSetup] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)

  // Without an answer neither form is shown: guessing could offer the first setup on a running server
  const checkStatus = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch('/api/auth/status')
      const data = await res.json()
      if (!res.ok || typeof data.isSetup !== 'boolean') throw new Error('no status')
      setIsSetup(data.isSetup)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void checkStatus()
  }, [checkStatus])

  if (isSetup === null) {
    return (
      <AuthShell>
        {failed ? (
          <ErrorState text={t('errors.statusCheck')} onRetry={checkStatus} />
        ) : (
          <div role="status" className="grid gap-3">
            <span className="sr-only">{t('loading')}</span>
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        )}
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={isSetup ? t('title') : t('setupTitle')}
      intro={isSetup ? undefined : t('setupIntro')}
    >
      <LoginForm setup={!isSetup} />
    </AuthShell>
  )
}
