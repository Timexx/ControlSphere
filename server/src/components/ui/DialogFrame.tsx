'use client'

import { useRef, type ReactNode } from 'react'
import * as RadixDialog from '@radix-ui/react-dialog'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import IconButton from './IconButton'

export type DialogFrameProps = {
  open: boolean
  onClose(): void
  title: string
  description?: string
  children: ReactNode
  wide?: boolean
  /** Not closable, e.g. while an action is running */
  locked?: boolean
}

export default function DialogFrame({ open, onClose, title, description, children, wide, locked }: DialogFrameProps) {
  const t = useTranslations('ui')
  // Radix only restores focus to its own Trigger. Read during render, before an autoFocus field takes over.
  const opener = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  if (open !== wasOpen.current) {
    wasOpen.current = open
    if (open && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null
  }

  return (
    <RadixDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked) onClose()
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[70] bg-scrim" />
        <RadixDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus({ preventScroll: true })
          }}
          className={cn(
            'fixed inset-x-0 bottom-0 z-[70] flex max-h-[calc(100dvh-24px)] flex-col overflow-hidden rounded-t-[24px] bg-up text-ink shadow-[inset_0_0_0_1px_var(--edge)]',
            'min-[600px]:bottom-auto min-[600px]:left-1/2 min-[600px]:right-auto min-[600px]:top-1/2 min-[600px]:w-[calc(100%-32px)] min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 min-[600px]:rounded-[22px]',
            wide ? 'min-[600px]:max-w-[640px]' : 'min-[600px]:max-w-[440px]',
          )}
        >
          <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] overflow-y-auto px-[18px] pb-[calc(18px+env(safe-area-inset-bottom))] pt-5 min-[600px]:p-6">
            <div className="grid gap-1.5 pr-10">
              <RadixDialog.Title className="text-title">{title}</RadixDialog.Title>
              {description && <RadixDialog.Description className="text-[14.5px] text-mut">{description}</RadixDialog.Description>}
            </div>
            {children}
          </div>
          {/* last in the DOM, so that the first control of the content gets the initial focus */}
          <RadixDialog.Close asChild>
            <IconButton label={t('close')} icon={X} disabled={locked} className="absolute right-2 top-3 min-[600px]:right-3 min-[600px]:top-4" />
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
