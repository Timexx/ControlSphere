'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, FileText, RefreshCw, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { copyText } from '@/components/ui/copy'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'
import TextField from '@/components/ui/TextField'
import { useToast } from '@/components/ui/Toast'
import { filterLines, MAX_LINES, splitLines, visibleText } from './log-view'
import { useLogContent } from './useLogContent'

export default function LogViewer({ name, onDelete }: { name: string; onDelete(): void }) {
  const t = useTranslations('serverLogs')
  const toast = useToast()
  const { content, problem, busy, reload } = useLogContent(name)
  const [filter, setFilter] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLPreElement>(null)
  const scrolled = useRef(false)

  const lines = useMemo(() => splitLines(content ?? ''), [content])
  const matches = useMemo(() => filterLines(lines, filter), [lines, filter])
  const text = useMemo(() => visibleText(matches), [matches])

  useEffect(() => {
    // Only on opening: a reload keeps the place
    if (scrolled.current || content === null || !view.current) return
    scrolled.current = true
    view.current.scrollTop = view.current.scrollHeight
  }, [content])

  const copy = async () => {
    if (!root.current) return
    const copied = await copyText(matches.join('\n'), root.current)
    toast(copied ? t('copied') : t('copyFailed'), { tone: copied ? 'ok' : 'crit' })
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([content ?? ''], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Card title={<span className="break-all font-mono text-[15px]">{name}</span>}>
      <div ref={root} className="grid min-w-0 gap-3">
        <div className="flex flex-wrap gap-2">
          <Button icon={RefreshCw} busy={busy} onClick={reload}>{t('reload')}</Button>
          <Button icon={Copy} disabled={matches.length === 0} onClick={copy}>{filter ? t('copyMatches') : t('copy')}</Button>
          <Button icon={Download} disabled={content === null} onClick={download}>{t('download')}</Button>
          <Button icon={Trash2} onClick={onDelete}>{t('delete')}</Button>
        </div>
        {problem && <ErrorState text={t(problem === 'gone' ? 'gone' : 'readFailed')} onRetry={reload} />}
        {content === null && !problem && <Skeleton className="h-72" />}
        {content !== null && lines.length === 0 && <EmptyState icon={FileText} title={t('emptyFile')} />}
        {content !== null && lines.length > 0 && (
          <>
            <TextField
              label={t('search')}
              hideLabel
              type="search"
              placeholder={t('search')}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <p role="status" className="text-side tabular-nums text-mut">
              {filter ? t('matches', { count: matches.length }) : t('lines', { count: lines.length })}
              {matches.length > MAX_LINES && ` ${t('cut', { max: MAX_LINES })}`}
            </p>
            {matches.length > 0 && (
              <pre
                ref={view}
                tabIndex={0}
                aria-label={t('content', { name })}
                className="max-h-[65dvh] min-h-[120px] w-full overflow-auto whitespace-pre-wrap break-all rounded-control bg-up2 px-3.5 py-3 font-mono text-[12.5px] leading-[1.6] text-ink"
              >
                {text}
              </pre>
            )}
          </>
        )}
      </div>
    </Card>
  )
}
