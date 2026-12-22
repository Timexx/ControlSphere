'use client'

import { useTranslations } from 'next-intl'
import Dialog from '@/components/ui/Dialog'

export default function CveInfoDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const t = useTranslations('security.info')
  return (
    <Dialog open={open} onClose={onClose} title={t('title')} wide>
      <div className="grid gap-3 text-[14.5px]">
        <p>{t('source')}</p>
        <a
          href="https://api.osv.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="justify-self-start font-mono text-code underline decoration-mut underline-offset-[3px] [overflow-wrap:anywhere]"
        >
          https://api.osv.dev
        </a>
        <p>{t('systems')}</p>
        <p>{t('when')}</p>
        <p className="text-mut">{t('counting')}</p>
        <p className="text-mut">{t('limits')}</p>
      </div>
    </Dialog>
  )
}
