'use client'

import { forwardRef, useId, type SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

type SelectProps = {
  label: string
  options: Array<{ value: string; label: string }>
  hint?: string
  hideLabel?: boolean
} & SelectHTMLAttributes<HTMLSelectElement>

/** className goes to the wrapper, so that the field can be placed in a layout. */
const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, hint, hideLabel, className, id, ...props },
  ref,
) {
  const generated = useId()
  const selectId = id ?? generated
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={selectId} className={hideLabel ? 'sr-only' : 'mb-[7px] block text-[14px] font-medium'}>{label}</label>
      <div className="relative">
        <select
          {...props}
          ref={ref}
          id={selectId}
          aria-describedby={hint ? `${selectId}-hint` : undefined}
          className="h-12 w-full appearance-none rounded-control bg-up2 pl-3.5 pr-10 text-[16px] text-ink disabled:opacity-[.45]"
        >
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown size={18} aria-hidden className="pointer-events-none absolute right-3 top-[15px] text-mut" />
      </div>
      {hint && <p id={`${selectId}-hint`} className="mt-[7px] text-side text-mut">{hint}</p>}
    </div>
  )
})

export default Select
