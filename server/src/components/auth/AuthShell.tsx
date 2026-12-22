import type { ReactNode } from 'react'

/** Frame of the pages outside the app: one calm column, no navigation. */
export default function AuthShell({ title, intro, children }: { title?: string; intro?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg px-4 py-10 text-ink min-[600px]:justify-center">
      <div className="w-full max-w-[400px]">
        <p className="text-section">ControlSphere</p>
        <svg aria-hidden viewBox="0 0 400 32" fill="none" className="mt-3 h-auto w-full text-mut">
          <path
            d="M0 16H150l8-5 8 5h12l7 12 10-26 9 19 6-5h10H400"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        {title && <h1 className="mt-6 text-statement-sm [overflow-wrap:anywhere]">{title}</h1>}
        {intro && <p className="mt-2 text-body text-mut">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  )
}
