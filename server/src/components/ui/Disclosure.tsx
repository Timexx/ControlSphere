'use client'

import { useId, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

type DisclosureProps = {
  head: ReactNode
  aside?: ReactNode
  below?: ReactNode
  open: boolean
  onToggle(): void
  children: ReactNode
}

/** head, aside and below sit inside the button: nothing interactive in there. */
export default function Disclosure({ head, aside, below, open, onToggle, children }: DisclosureProps) {
  const bodyId = useId()
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onClick={onToggle}
        className="group grid min-h-[44px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-[3px] py-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-2 decoration-mut underline-offset-[3px] group-hover:[&_b]:underline">
          <Chevron size={16} className="flex-none text-mut" aria-hidden />
          {head}
        </span>
        <span className="text-[14px] tabular-nums">{aside}</span>
        {below && <span className="col-span-2 block min-w-0 pl-6">{below}</span>}
      </button>
      {open && (
        <div id={bodyId} className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2.5 pb-4 pt-0.5 text-[14.5px] min-[600px]:pl-6">
          {children}
        </div>
      )}
    </div>
  )
}
