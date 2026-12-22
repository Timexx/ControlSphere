import type { ReactNode } from 'react'

export default function SettingRow({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3.5 py-3">
      <div className="min-w-0">
        <p className="text-body text-ink">{title}</p>
        {text && <p className="text-side text-mut">{text}</p>}
      </div>
      {children}
    </div>
  )
}
