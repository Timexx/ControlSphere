'use client'

import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import IconButton from '@/components/ui/IconButton'
import { cn } from '@/lib/utils'
import { AsideSlotContext } from './aside-context'
import { useSheet } from './useSheet'

interface ShellAsideProps {
  /** Only matters on phones, where the content is a sheet. */
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
}

/** Right column on wide screens, card below the page on medium ones, sheet on phones. */
export default function ShellAside({ open, onClose, label, children }: ShellAsideProps) {
  const t = useTranslations('shell')
  const slot = useContext(AsideSlotContext)
  const { modal, sheetRef, trapTab } = useSheet(open, onClose)

  if (!slot) return null

  return createPortal(
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-scrim transition-opacity duration-300 min-[600px]:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />
      <aside
        ref={sheetRef}
        role={modal ? 'dialog' : undefined}
        aria-modal={modal || undefined}
        aria-label={label}
        tabIndex={-1}
        onKeyDown={trapTab}
        className={cn(
          'fixed bottom-[var(--dock-b,0px)] left-0 right-[var(--dock-r,0px)] z-50 flex max-h-[calc(100dvh-24px)] flex-col gap-[18px] overflow-y-auto overscroll-contain rounded-t-[24px] outline-none bg-up px-[18px] pb-[calc(18px+env(safe-area-inset-bottom))] pt-5 shadow-[0_24px_60px_-20px_var(--scrim),inset_0_1px_0_var(--edge)] duration-300',
          'min-[600px]:visible min-[600px]:static min-[600px]:z-auto min-[600px]:mb-4 min-[600px]:ml-3 min-[600px]:mr-4 min-[600px]:mt-2 min-[600px]:max-h-none min-[600px]:translate-y-0 min-[600px]:rounded-[22px] min-[600px]:p-[22px] min-[600px]:transition-none',
          '[&>*]:flex-none wide:m-0 wide:h-full',
          open ? 'translate-y-0 transition-transform' : 'invisible translate-y-[102%] transition-[transform,visibility]',
        )}
      >
        <IconButton
          label={t('aside.close')}
          icon={X}
          onClick={onClose}
          className="-mb-2 -mr-2 -mt-2 self-end min-[600px]:hidden"
        />
        {children}
      </aside>
    </>,
    slot,
  )
}
