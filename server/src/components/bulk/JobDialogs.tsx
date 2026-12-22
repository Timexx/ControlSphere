'use client'

import { useRef } from 'react'
import { Ban, FileText, SkipForward, Trash2, Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { isActive } from './progress'
import type { Job } from './types'

export type Pending = { kind: 'abort' | 'delete'; id: string }

interface Props {
  pending: Pending | null
  job: Job | undefined
  onClose(): void
  onAbort(id: string): Promise<void>
  onDelete(id: string): Promise<void>
}

export default function JobDialogs({ pending, job, onClose, onAbort, onDelete }: Props) {
  const t = useTranslations('bulkManagement.dialogs')
  // Kept while the dialog closes
  const last = useRef(pending)
  if (pending) last.current = pending
  const kind = last.current?.kind ?? 'abort'
  const name = job?.name || job?.command || ''

  const confirm = async () => {
    if (!pending) return
    try {
      await (pending.kind === 'abort' ? onAbort(pending.id) : onDelete(pending.id))
    } catch {
      throw new Error(t(`${pending.kind}.failed`))
    }
  }

  const facts = kind === 'abort'
    ? [
        { icon: Ban, text: t('abort.stops') },
        { icon: SkipForward, text: t('abort.skips') },
        { icon: Undo2, text: t('abort.keeps') },
      ]
    : [
        ...(job && isActive(job.status) ? [{ icon: Ban, text: t('delete.running') }] : []),
        { icon: Trash2, text: t('delete.removes') },
        { icon: FileText, text: t('delete.audit') },
      ]

  return (
    <ConfirmDialog
      open={pending !== null}
      onClose={onClose}
      onConfirm={confirm}
      title={t(`${kind}.title`, { name: name.slice(0, 60) })}
      facts={facts}
      confirmLabel={t(`${kind}.confirm`)}
      danger
    />
  )
}
