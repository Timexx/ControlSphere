'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Code, Heading, List } from 'lucide-react'
import Button from '@/components/ui/Button'
import IconButton from '@/components/ui/IconButton'
import TextButton from '@/components/ui/TextButton'
import { looksLikeCredentials } from './markdown-parse'
import type { SaveState } from './useAutosave'

type Insert = 'heading' | 'list' | 'code'

interface Props {
  value: string
  state: SaveState
  onChange(value: string): void
  onSave(): void
  onDone(): void
}

export default function DocsEditor({ value, state, onChange, onSave, onDone }: Props) {
  const t = useTranslations('machinePage.docs')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const element = area.current
    element?.focus({ preventScroll: true })
    element?.setSelectionRange(element.value.length, element.value.length)
  }, [])

  useLayoutEffect(() => {
    const element = area.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.max(220, element.scrollHeight + 2)}px`
  }, [value])

  const insert = (kind: Insert) => {
    const element = area.current
    if (!element) return
    const { selectionStart: from, selectionEnd: to } = element
    const selected = value.slice(from, to)
    const lead = from && value[from - 1] !== '\n' ? '\n' : ''
    const text =
      kind === 'heading' ? `## ${selected || t('headingText')}`
      : kind === 'list' ? (selected || t('listText')).split('\n').map((line) => `- ${line}`).join('\n')
      : `\`\`\`\n${selected || t('codeText')}\n\`\`\`\n`
    element.setRangeText(lead + text, from, to, 'end')
    onChange(element.value)
    element.focus({ preventScroll: true })
  }

  return (
    <>
      <div role="group" aria-label={t('format')} className="mb-2 flex items-center gap-1">
        <IconButton label={t('heading')} icon={Heading} onClick={() => insert('heading')} />
        <IconButton label={t('list')} icon={List} onClick={() => insert('list')} />
        <IconButton label={t('code')} icon={Code} onClick={() => insert('code')} />
        <Button className="ml-auto" onClick={onDone}>{t('done')}</Button>
      </div>
      <textarea
        ref={area}
        aria-label={t('field')}
        className="block w-full resize-none overflow-hidden rounded-control bg-up2 p-3.5 font-mono text-[16px] leading-relaxed text-ink min-[600px]:text-[14.5px]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onSave}
      />
      <div role="status" className="mt-2 flex flex-wrap items-center gap-x-3 text-side text-mut">
        <span className={state === 'error' ? 'text-crit' : undefined}>
          {state === 'saving' ? t('saving') : state === 'saved' ? t('saved') : state === 'error' ? t('notSaved') : t('automatic')}
        </span>
        {state === 'error' && <TextButton onClick={onSave}>{t('retry')}</TextButton>}
      </div>
      {looksLikeCredentials(value) && (
        <p className="mt-2.5 flex gap-2.5 text-side text-warn">
          <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
          {t('credentials')}
        </p>
      )}
    </>
  )
}
