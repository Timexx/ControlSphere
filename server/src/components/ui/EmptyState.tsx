import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type EmptyStateProps = { icon: LucideIcon; title: string; text?: string; heading?: boolean; children?: ReactNode }

/** `heading`: the title is the heading of the whole page. */
export default function EmptyState({ icon: Icon, title, text, heading, children }: EmptyStateProps) {
  const Title = heading ? 'h1' : 'p'
  return (
    <div className="flex items-start gap-3 pb-3 pt-2">
      <Icon size={26} className="flex-none text-mut" aria-hidden />
      <div className="min-w-0">
        <Title className="font-medium text-ink">{title}</Title>
        {text && <p className="text-side text-mut">{text}</p>}
        {children && <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  )
}
