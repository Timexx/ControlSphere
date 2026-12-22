import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { toneBadge, type Tone } from './tone'

export default function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-[7px] px-[7px] py-0.5 text-[12.5px]', toneBadge[tone])}>
      {children}
    </span>
  )
}
