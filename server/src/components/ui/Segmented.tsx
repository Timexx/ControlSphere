'use client'

import { cn } from '@/lib/utils'

type SegmentedProps<T extends string> = {
  label: string
  options: Array<{ value: T; label: string }>
  value: T
  onChange(v: T): void
  full?: boolean
}

export default function Segmented<T extends string>({ label, options, value, onChange, full }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('max-w-full flex-wrap rounded-[11px] bg-up p-[3px] [.on-card_&]:bg-up2', full ? 'flex w-full' : 'inline-flex')}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-11 whitespace-nowrap rounded-[8px] px-[13px] text-center text-side font-medium transition-colors min-[600px]:h-8',
            option.value === value ? 'bg-up2 text-ink [.on-card_&]:bg-up' : 'text-mut hover:text-ink',
            full && 'flex-1',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
