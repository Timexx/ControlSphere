import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type EmptyStateProps = { icon: LucideIcon; title: string; text?: string; children?: ReactNode }

export default function EmptyState({ icon: Icon, title, text, children }: EmptyStateProps) {
  return (
    <div className="flex items-start gap-3 pb-3 pt-2">
      <Icon size={26} className="flex-none text-mut" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium text-ink">{title}</p>
        {text && <p className="text-side text-mut">{text}</p>}
        {children && <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  )
}
