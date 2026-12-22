'use client'

import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const TextButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function TextButton(
  { className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={cn(
        'inline-flex min-h-[44px] items-center rounded-[4px] text-[14px] text-ink underline decoration-mut underline-offset-[3px]',
        'disabled:cursor-default disabled:opacity-[.45] min-[600px]:min-h-[24px]',
        className,
      )}
    />
  )
})

export default TextButton
