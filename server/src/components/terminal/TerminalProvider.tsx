'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { History, UserCog } from 'lucide-react'
import { useStepUp } from '@/components/StepUpProvider'

const TerminalDock = dynamic(() => import('./TerminalDock'), { ssr: false })

export interface TerminalTarget {
  id: string
  hostname: string
}

interface TerminalControl {
  /** Asks for the password unless it was confirmed in the last minutes. Replaces an open terminal. */
  openTerminal(target: TerminalTarget): Promise<void>
}

const TerminalContext = createContext<TerminalControl | null>(null)

/** Keeps the terminal outside of the pages, so a page change does not end the session. */
export default function TerminalProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('terminalDock')
  const { confirm } = useStepUp()
  const [target, setTarget] = useState<TerminalTarget | null>(null)
  const [covered, setCovered] = useState(false)
  const page = useRef<HTMLDivElement>(null)

  const authorize = useCallback((hostname: string) => confirm({
    title: t('askTitle', { hostname }),
    facts: [
      { icon: UserCog, text: t('factRoot') },
      { icon: History, text: t('factAudit') },
    ],
    confirmLabel: t('open'),
    allowRecent: true,
  }), [confirm, t])

  const openTerminal = useCallback(async (next: TerminalTarget) => {
    if (await authorize(next.hostname)) setTarget(next)
  }, [authorize])

  // Behind the full screen nothing should be reachable with the keyboard
  useEffect(() => {
    page.current?.toggleAttribute('inert', target !== null && covered)
  }, [target, covered])

  const value = useMemo(() => ({ openTerminal }), [openTerminal])

  return (
    <TerminalContext.Provider value={value}>
      <div ref={page}>{children}</div>
      {target && (
        <TerminalDock
          key={target.id}
          target={target}
          onAuthorize={() => authorize(target.hostname)}
          onCoverChange={setCovered}
          onClose={() => setTarget(null)}
        />
      )}
    </TerminalContext.Provider>
  )
}

export function useTerminal(): TerminalControl {
  const control = useContext(TerminalContext)
  if (!control) throw new Error('useTerminal needs a TerminalProvider')
  return control
}
