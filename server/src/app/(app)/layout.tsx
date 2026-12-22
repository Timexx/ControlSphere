import type { ReactNode } from 'react'
import AppShell from '@/components/AppShell'
import RealtimeProvider from '@/components/RealtimeProvider'

/** Frame of all pages behind the login. It stays mounted, only the page inside changes. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RealtimeProvider>
      <AppShell>{children}</AppShell>
    </RealtimeProvider>
  )
}
