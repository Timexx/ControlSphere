'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, Check, Copy } from 'lucide-react'
import { copyText } from './copy'

export default function CodeBlock({ text, label }: { text: string; label: string }) {
  const t = useTranslations('ui')
  const root = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)

  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(null), 2000)
    return () => clearTimeout(timer)
  }, [result])

  const copy = async () => {
    if (!root.current) return
    setResult((await copyText(text, root.current)) ? 'copied' : 'failed')
  }

  const Icon = result === 'copied' ? Check : result === 'failed' ? AlertCircle : Copy

  return (
    <div ref={root} className="relative my-0.5 w-full min-w-0">
      <pre
        role="group"
        aria-label={label}
        tabIndex={0}
        className="min-h-[52px] overflow-x-auto rounded-control bg-up2 py-[13px] pl-[15px] pr-[52px] font-mono text-[13.5px] leading-[1.6] text-ink"
      >
        {text}
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label={`${t('copy')}: ${label}`}
        title={t('copy')}
        className="absolute right-0 top-0 grid h-[52px] w-[52px] place-items-center rounded-control bg-up2 text-mut hover:text-ink"
      >
        <Icon size={17} aria-hidden />
      </button>
      <span role="status" className="sr-only">
        {result === 'copied' ? t('copied') : result === 'failed' ? t('copyFailed') : ''}
      </span>
    </div>
  )
}
