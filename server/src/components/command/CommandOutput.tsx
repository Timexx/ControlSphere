'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { parseAnsi } from '@/lib/ansi'
import { cn } from '@/lib/utils'
import type { CommandResult } from './useCommandResult'

// Classes set by parseAnsi, listed so that Tailwind generates them: font-bold opacity-60 italic underline

const MAX_LINES = 5000
/** Distance from the bottom (px) that still counts as "at the bottom". */
const STICK_DISTANCE = 24

/** The last `count` lines, found from the end without splitting the whole text. */
function lastLines(text: string, count: number): string {
  let index = text.endsWith('\n') ? text.length - 1 : text.length
  for (let line = 0; line < count; line++) {
    if (index <= 0) return text
    index = text.lastIndexOf('\n', index - 1)
    if (index < 0) return text
  }
  return text.slice(index + 1)
}

interface CommandOutputProps {
  result: CommandResult
  className?: string
  /** Replaces the default text shown while there is no output. */
  emptyHint?: string
}

export default function CommandOutput({ result, className, emptyHint }: CommandOutputProps) {
  const t = useTranslations('remote.command')
  const ref = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const spans = useMemo(() => parseAnsi(lastLines(result.output, MAX_LINES)), [result.output])
  const running = result.state === 'running' || result.state === 'cancelling'

  // A new command follows the output again
  useEffect(() => {
    stickToBottom.current = true
  }, [result.startedAt])

  useEffect(() => {
    const element = ref.current
    if (element && stickToBottom.current) element.scrollTop = element.scrollHeight
  }, [spans])

  const handleScroll = () => {
    const element = ref.current
    if (!element) return
    stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight <= STICK_DISTANCE
  }

  return (
    <div
      ref={ref}
      role="log"
      tabIndex={0}
      onScroll={handleScroll}
      className={cn('overflow-y-auto bg-[#0f161d] p-6 font-mono text-sm text-cyan-300', className)}
    >
      {spans.length > 0 ? (
        <pre className="whitespace-pre-wrap break-words">
          {spans.map((span, index) => (
            <span key={index} className={span.className} style={span.style}>
              {span.text}
            </span>
          ))}
        </pre>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
          {running && <Loader2 className="h-8 w-8 animate-spin" />}
          <span>{emptyHint ?? t(running ? 'waitingForOutput' : 'noOutput')}</span>
        </div>
      )}
    </div>
  )
}
