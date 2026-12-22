'use client'

import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type CardProps = {
  title?: ReactNode
  note?: ReactNode
  aside?: ReactNode
  className?: string
  id?: string
  children: ReactNode
}

export default function Card({ title, note, aside, className, id, children }: CardProps) {
  const titleId = useId()
  return (
    <section
      id={id}
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'on-card min-w-0 rounded-[18px] bg-up px-4 py-[18px] shadow-[inset_0_1px_0_var(--edge)]',
        'min-[600px]:rounded-card min-[600px]:px-[22px] min-[600px]:py-5',
        className,
      )}
    >
      {(title || note || aside) && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {title && <h2 id={titleId} className="text-section text-ink">{title}</h2>}
          {note && <p className="text-side text-mut">{note}</p>}
          {aside && <div className="ml-auto">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
