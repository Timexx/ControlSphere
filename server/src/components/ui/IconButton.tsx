'use client'

import { forwardRef, type ButtonHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type IconButtonProps = { label: string; icon: LucideIcon; pressed?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon: Icon, pressed, className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      title={label}
      {...props}
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        'grid h-11 w-11 flex-none place-items-center rounded-[10px] text-mut transition-colors hover:bg-up2 hover:text-ink',
        'disabled:cursor-default disabled:opacity-[.45] min-[600px]:h-[38px] min-[600px]:w-[38px]',
        pressed && 'bg-up2 text-ink',
        className,
      )}
    >
      <Icon size={18} aria-hidden />
    </button>
  )
})

export default IconButton
