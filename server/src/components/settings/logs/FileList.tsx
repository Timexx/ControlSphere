'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import RowList from '@/components/ui/RowList'
import { cn, formatBytes } from '@/lib/utils'
import type { LogFile } from './log-view'

type Props = { files: LogFile[]; selected: string | null; onSelect(name: string): void }

export default function FileList({ files, selected, onSelect }: Props) {
  const t = useTranslations('serverLogs')
  const format = useFormatter()

  return (
    <RowList>
      {files.map((file) => {
        const current = file.name === selected
        return (
          <button
            key={file.name}
            type="button"
            aria-current={current ? 'true' : undefined}
            onClick={() => onSelect(file.name)}
            className="group grid min-h-[44px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3 text-left"
          >
            <span className={cn('min-w-0 break-all font-mono text-[13.5px] group-hover:underline', current && 'font-medium')}>{file.name}</span>
            <span className="w-4">{current && <Check size={16} aria-hidden />}</span>
            <span className="col-span-2 text-side tabular-nums text-mut">
              {t('fileMeta', {
                size: formatBytes(file.size, 1),
                date: format.dateTime(new Date(file.modifiedAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }),
              })}
            </span>
          </button>
        )
      })}
    </RowList>
  )
}
