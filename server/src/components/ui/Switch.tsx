'use client'

import { cn } from '@/lib/utils'

type SwitchProps = { label: string; checked: boolean; onChange(checked: boolean): void; disabled?: boolean }

/** For settings that apply at once. The visible text stands beside it, so `label` is only for screen readers. */
export default function Switch({ label, checked, onChange, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-11 w-[52px] flex-none place-items-center rounded-control disabled:cursor-default disabled:opacity-[.45] min-[600px]:h-8"
    >
      <span className={cn('block h-[26px] w-11 rounded-full p-[3px] transition-colors', checked ? 'bg-btn' : 'bg-mut')}>
        <span className={cn('block h-5 w-5 rounded-full bg-up transition-transform', checked && 'translate-x-[18px] bg-onbtn')} />
      </span>
    </button>
  )
}
