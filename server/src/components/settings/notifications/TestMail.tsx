'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle2, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Disclosure from '@/components/ui/Disclosure'
import { HttpError, request } from '@/lib/request'
import { testPayload, type FormState } from './form'
import { testFailure, type TestFailure } from './summary'
import { parseRecipients, testErrors, type Errors } from './validate'

type Result = { ok: true; to: string[] } | { ok: false; failure: TestFailure; detail: string | null }

type Props = { form: FormState; stored: boolean; onInvalid(errors: Errors): void; onTested(): void }

export default function TestMail({ form, stored, onInvalid, onTested }: Props) {
  const t = useTranslations('notifications.test')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const recipients = parseRecipients(form.recipients)

  const send = async () => {
    const errors = testErrors(form)
    setResult(null)
    if (Object.keys(errors).length > 0) {
      onInvalid(errors)
      return
    }
    setBusy(true)
    setDetailOpen(false)
    try {
      const data = await request<{ sentTo: string[] }>('/api/notification-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload(form, stored)),
      })
      setResult({ ok: true, to: data.sentTo })
    } catch (error) {
      const http = error instanceof HttpError ? error : null
      setResult({ ok: false, failure: testFailure(http?.status ?? null), detail: http?.code ?? null })
    } finally {
      setBusy(false)
      onTested()
    }
  }

  return (
    <div className="mt-3.5 grid gap-2.5">
      <p className="min-w-0 break-words text-side text-mut">
        {recipients.length > 0 ? t('goesTo', { list: recipients.join(', ') }) : t('nobody')}
      </p>
      <div>
        <Button icon={Send} busy={busy} onClick={send}>{t('send')}</Button>
      </div>
      <div role="status" className="min-w-0">
        {busy && <span className="sr-only">{t('sending')}</span>}
        {result?.ok && (
          <p className="flex min-w-0 gap-2.5 break-words text-[14.5px]">
            <CheckCircle2 size={18} className="mt-0.5 flex-none text-ok" aria-hidden />
            {t('sent', { list: result.to.join(', ') })}
          </p>
        )}
        {result && !result.ok && (
          <p className="flex gap-2.5 text-[14.5px]">
            <AlertCircle size={18} className="mt-0.5 flex-none text-crit" aria-hidden />
            {t(`failed.${result.failure}`)}
          </p>
        )}
      </div>
      {result && !result.ok && result.detail && (
        <Disclosure
          head={<span className="text-[14.5px]">{t('detail')}</span>}
          open={detailOpen}
          onToggle={() => setDetailOpen((value) => !value)}
        >
          <pre className="w-full whitespace-pre-wrap break-words rounded-control bg-up2 px-3.5 py-3 font-mono text-[13px]">{result.detail}</pre>
        </Disclosure>
      )}
    </div>
  )
}
