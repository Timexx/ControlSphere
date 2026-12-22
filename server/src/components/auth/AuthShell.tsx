import type { ReactNode } from 'react'
import BrandMark from '@/components/ui/BrandMark'

/** Frame of the pages outside the app: one calm column, no navigation. */
export default function AuthShell({ title, intro, children }: { title?: string; intro?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg px-4 py-10 text-ink min-[600px]:justify-center">
      <div className="w-full max-w-[400px]">
        <p className="flex items-center gap-3 text-section">
          <BrandMark className="h-11 w-11 flex-none" />
          ControlSphere
        </p>
        {title && <h1 className="mt-6 text-statement-sm [overflow-wrap:anywhere]">{title}</h1>}
        {intro && <p className="mt-2 text-body text-mut">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  )
}
