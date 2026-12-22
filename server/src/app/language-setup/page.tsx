'use client'

import { useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Check, Loader2 } from 'lucide-react'
import AuthShell from '@/components/auth/AuthShell'

const LANGUAGES = ['de', 'en'] as const
type Language = (typeof LANGUAGES)[number]

export default function LanguageSetupPage() {
  const t = useTranslations('languageSetup')
  const locale = useLocale()
  const [saving, setSaving] = useState<Language | null>(null)
  const [failed, setFailed] = useState<'saveFailed' | 'unreachable' | null>(null)
  const sending = useRef(false)

  const fail = (key: 'saveFailed' | 'unreachable') => {
    sending.current = false
    setSaving(null)
    setFailed(key)
  }

  const select = async (language: Language) => {
    if (sending.current) return
    sending.current = true
    setSaving(language)
    setFailed(null)
    try {
      const res = await fetch('/api/user/language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language }),
      })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const data = await res.json().catch(() => null)
      if (!res.ok || data === null) return fail('saveFailed')
      // The server asks for the address only from admins, and only while none is stored
      window.location.replace(data.needsServerSetup ? '/server-setup' : '/')
    } catch {
      fail('unreachable')
    }
  }

  return (
    <AuthShell title={t('title')} intro={t('intro')}>
      <div role="group" aria-label={t('title')} className="grid gap-2.5">
        {LANGUAGES.map((language) => (
          <button
            key={language}
            type="button"
            onClick={() => void select(language)}
            disabled={saving !== null}
            aria-busy={saving === language || undefined}
            className="flex min-h-[72px] items-center justify-between gap-3 rounded-card bg-up px-5 text-left transition hover:shadow-[inset_0_0_0_1px_var(--mut)] disabled:cursor-default disabled:opacity-[.45] disabled:shadow-none aria-busy:opacity-100"
          >
            <span lang={language} className="text-title">{t(`languages.${language}`)}</span>
            {saving === language ? (
              <>
                <Loader2 size={20} className="flex-none animate-spin" aria-hidden />
                <span className="sr-only">{t('saving')}</span>
              </>
            ) : (
              locale === language && (
                <span className="flex items-center gap-1.5 text-side text-mut">
                  <Check size={16} className="flex-none" aria-hidden />
                  {t('current')}
                </span>
              )
            )}
          </button>
        ))}
      </div>
      <p role="alert" className="mt-3 text-[14px] text-crit empty:hidden">{failed && t(`errors.${failed}`)}</p>
      <p className="mt-4 text-side text-mut">{t('later')}</p>
    </AuthShell>
  )
}
