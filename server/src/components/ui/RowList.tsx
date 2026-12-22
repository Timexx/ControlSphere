import type { ReactNode } from 'react'

export default function RowList({ children }: { children: ReactNode }) {
  return <div className="min-w-0 divide-y divide-edge">{children}</div>
}
