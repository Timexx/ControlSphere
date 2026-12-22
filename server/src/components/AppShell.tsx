'use client'

import { useCallback, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from '@/components/SessionProvider'
import AddAgentModal from './AddAgentModal'
import { AsideSlotContext } from './shell/aside-context'
import CommandPalette from './shell/CommandPalette'
import Notices from './shell/Notices'
import Rail from './shell/Rail'
import TopBar from './shell/TopBar'
import { useShellStatus } from './shell/useShellStatus'

/** The terminal sets --dock-b and --dock-r to make room for itself. */
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { role } = useSession()
  const { hasCritical, updateAvailable } = useShellStatus(role, pathname)
  const [asideSlot, setAsideSlot] = useState<HTMLDivElement | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [addingMachine, setAddingMachine] = useState(false)
  const addMachine = useCallback(() => setAddingMachine(true), [])

  return (
    <AsideSlotContext.Provider value={asideSlot}>
      <div className="min-h-screen bg-bg pb-[var(--dock-b,0px)] pr-[var(--dock-r,0px)] text-ink">
        <div className="min-[600px]:grid min-[600px]:min-h-[calc(100dvh-var(--dock-b,0px))] min-[600px]:grid-cols-[76px_minmax(0,1fr)] min-[600px]:grid-rows-[auto_1fr] wide:grid-cols-[76px_minmax(0,1fr)_auto]">
          <Rail
            role={role}
            pathname={pathname}
            hasCritical={hasCritical}
            updateAvailable={updateAvailable}
            className="min-[600px]:col-start-1 min-[600px]:row-span-2 min-[600px]:row-start-1"
          />
          <div className="flex min-w-0 flex-col px-4 pb-[calc(88px+env(safe-area-inset-bottom))] pt-3.5 min-[600px]:col-start-2 min-[600px]:row-start-1 min-[600px]:px-6 min-[600px]:pb-5 min-[600px]:pt-4 wide:row-span-2 wide:px-7 wide:pb-7">
            <TopBar onSearch={() => setPaletteOpen(true)} onAddMachine={addMachine} />
            <Notices />
            <main className="min-w-0 flex-1">
              <div className="[container:page/inline-size]">{children}</div>
            </main>
          </div>
          {/* Filled by ShellAside; takes no space while empty */}
          <div
            ref={setAsideSlot}
            className="empty:hidden min-[600px]:col-start-2 min-[600px]:row-start-2 wide:sticky wide:top-0 wide:col-start-3 wide:row-span-2 wide:row-start-1 wide:h-[calc(100dvh-var(--dock-b,0px))] wide:w-[345px] wide:self-start wide:py-3.5 wide:pr-3.5"
          />
        </div>
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={role} onAddMachine={addMachine} />
        {addingMachine && <AddAgentModal onClose={() => setAddingMachine(false)} />}
      </div>
    </AsideSlotContext.Provider>
  )
}
