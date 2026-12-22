'use client'

import { AlertCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'

type Props = { saving: boolean; problem: string | null; onSave(): void; onDiscard(): void }

export default function SaveBar({ saving, problem, onSave, onDiscard }: Props) {
  const t = useTranslations('notifications.bar')
  return (
    // on phones the navigation bar lies over the bottom of the page
    <div className="sticky bottom-[calc(var(--dock-b,0px)+76px+env(safe-area-inset-bottom))] z-20 mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-card bg-up px-4 py-3 shadow-[0_12px_40px_-12px_var(--scrim),inset_0_0_0_1px_var(--edge)] min-[600px]:bottom-[calc(var(--dock-b,0px)+12px)]">
      <div role="status" className="min-w-0 flex-1 basis-[180px]">
        <p className="text-body font-medium text-ink">{t('unsaved')}</p>
        {problem && (
          <p className="flex gap-[7px] break-words text-[14px] text-crit">
            <AlertCircle size={16} className="mt-0.5 flex-none" aria-hidden />
            {problem}
          </p>
        )}
      </div>
      <Button onClick={onDiscard} disabled={saving}>{t('discard')}</Button>
      <Button variant="primary" busy={saving} onClick={onSave}>{t('save')}</Button>
    </div>
  )
}
