'use client'

import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

type TextFieldProps = {
  label: string
  error?: string
  hint?: string
  mono?: boolean
  hideLabel?: boolean
} & InputHTMLAttributes<HTMLInputElement>

/** className goes to the wrapper, so that the field can be placed in a layout. */
const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, mono, hideLabel, className, id, 'aria-describedby': describedBy, ...props },
  ref,
) {
  const generated = useId()
  const inputId = id ?? generated
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'mb-[7px] block text-[14px] font-medium'}>
        {label}
      </label>
      <input
        {...props}
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={[describedBy, hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined}
        className={cn(
          'h-12 w-full rounded-control bg-up2 px-3.5 text-[16px] text-ink placeholder:text-mut disabled:opacity-[.45]',
          mono && 'font-mono text-[15px]',
          error && 'shadow-[inset_0_0_0_1.5px_var(--crit)]',
        )}
      />
      {hint && <p id={hintId} className="mt-[7px] text-side text-mut">{hint}</p>}
      {error && (
        <p id={errorId} role="alert" className="mt-[7px] flex gap-[7px] text-[14px] text-crit">
          <AlertCircle size={16} className="mt-0.5 flex-none" aria-hidden />
          {error}
        </p>
      )}
    </div>
  )
})

export default TextField
