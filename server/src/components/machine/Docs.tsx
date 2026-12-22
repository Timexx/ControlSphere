'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import TextButton from '@/components/ui/TextButton'
import DocsEditor from './DocsEditor'
import Markdown from './markdown'
import { useAutosave } from './useAutosave'

interface Props {
  machineId: string
  notes: string
  canWrite: boolean
  onSaved(notes: string): void
}

export default function Docs({ machineId, notes, canWrite, onSaved }: Props) {
  const t = useTranslations('machinePage.docs')
  const { draft, change, flush, state } = useAutosave(machineId, notes, onSaved)
  // Text left over from a failed save opens the editor again
  const [editing, setEditing] = useState(() => canWrite && state === 'error')

  if (canWrite && editing) {
    return (
      <Card title={t('title')}>
        <DocsEditor
          value={draft}
          state={state}
          onChange={change}
          onSave={() => void flush()}
          onDone={() => {
            void flush()
            setEditing(false)
          }}
        />
      </Card>
    )
  }

  const text = canWrite ? draft : notes
  const status = state === 'error' && (
    <p role="alert" className="mb-2 flex flex-wrap items-center gap-x-3 text-side text-crit">
      {t('notSaved')}
      <TextButton onClick={() => void flush()}>{t('retry')}</TextButton>
    </p>
  )

  if (!text.trim()) {
    return (
      <Card title={t('emptyTitle')}>
        {status}
        {canWrite && (
          <>
            <p className="mb-3 text-side text-mut">{t('emptyText')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  change(t('template'))
                  setEditing(true)
                }}
              >
                {t('fromTemplate')}
              </Button>
              <Button variant="ghost" onClick={() => setEditing(true)}>{t('startEmpty')}</Button>
            </div>
          </>
        )}
      </Card>
    )
  }

  return (
    <Card title={t('title')} aside={canWrite ? <TextButton onClick={() => setEditing(true)}>{t('edit')}</TextButton> : undefined}>
      {status}
      <Markdown source={text} copyLabel={t('copy')} />
    </Card>
  )
}
