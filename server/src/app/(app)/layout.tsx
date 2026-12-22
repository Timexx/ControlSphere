import type { ReactNode } from 'react'
import AppShell from '@/components/AppShell'
import RealtimeProvider from '@/components/RealtimeProvider'
import SessionProvider from '@/components/SessionProvider'
import StepUpProvider from '@/components/StepUpProvider'
import TerminalProvider from '@/components/terminal/TerminalProvider'
import { ToastProvider } from '@/components/ui/Toast'

/** Frame of all pages behind the login. It stays mounted, only the page inside changes. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RealtimeProvider>
      <SessionProvider>
        <ToastProvider>
          <StepUpProvider>
            <TerminalProvider>
              <AppShell>{children}</AppShell>
            </TerminalProvider>
          </StepUpProvider>
        </ToastProvider>
      </SessionProvider>
    </RealtimeProvider>
  )
}
