'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { History, Package, TerminalSquare, UserCog } from 'lucide-react'
import { useStepUp } from '@/components/StepUpProvider'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { newRequestId } from '@/lib/request-id'
import {
  addShell, closeTab, MAX_TABS, NO_TABS, openUpdateTab, selectTab, shellOf, turnIntoShell, updateTabOf,
  type TabState, type TerminalTarget,
} from './tabs'
import { isActive, type UpdateRun } from './update-run'
import { useUpdateRuns } from './useUpdateRuns'

export type { TerminalTarget } from './tabs'

const TerminalDock = dynamic(() => import('./TerminalDock'), { ssr: false })

interface TerminalControl {
  /** Shows the open shell of the machine, or starts one after asking for the password. */
  openTerminal(target: TerminalTarget): Promise<void>
  /** Installs updates in a tab of their own. The caller has asked for the password. */
  startUpdate(target: TerminalTarget, label: string, packages: string[] | 'all'): boolean
  showUpdate(target: TerminalTarget): void
  isUpdating(machineId: string): boolean
}

const TerminalContext = createContext<TerminalControl | null>(null)

/** Keeps terminals and updates outside of the pages, so a page change does not end them. */
export default function TerminalProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('terminalDock')
  const toast = useToast()
  const { confirm } = useStepUp()
  const [state, setState] = useState<TabState>(NO_TABS)
  const [covered, setCovered] = useState(false)
  const [closing, setClosing] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  // Dialogs and messages answer later than the render they started in
  const latest = useRef(state)
  latest.current = state

  const showUpdate = useCallback((target: TerminalTarget) => {
    setState((current) => openUpdateTab(current, target, newRequestId('tab')))
  }, [])

  const onUpdateEnd = useCallback((run: UpdateRun) => {
    const tab = updateTabOf(latest.current, run.target.id)
    if (tab && tab.id === latest.current.activeId) return
    const done = run.exitCode === 0
    toast(t(done ? 'updateDone' : 'updateFailed', { hostname: run.target.hostname }), {
      tone: done ? 'ok' : 'crit',
      action: { label: t('show'), onClick: () => showUpdate(run.target) },
    })
  }, [toast, t, showUpdate])

  const { runs, start, cancel } = useUpdateRuns(onUpdateEnd)

  const authorize = useCallback((hostname: string) => confirm({
    title: t('askTitle', { hostname }),
    facts: [
      { icon: UserCog, text: t('factRoot') },
      { icon: History, text: t('factAudit') },
    ],
    confirmLabel: t('open'),
    allowRecent: true,
  }), [confirm, t])

  const newShell = useCallback(async (target: TerminalTarget) => {
    if (latest.current.tabs.length >= MAX_TABS) {
      toast(t('tooMany', { count: MAX_TABS }), { tone: 'warn' })
      return
    }
    if (await authorize(target.hostname)) setState((current) => addShell(current, target, newRequestId('tab')))
  }, [authorize, toast, t])

  const openTerminal = useCallback(async (target: TerminalTarget) => {
    const open = shellOf(latest.current, target.id)
    if (open) setState((current) => selectTab(current, open.id))
    else await newShell(target)
  }, [newShell])

  const startUpdate = useCallback((target: TerminalTarget, label: string, packages: string[] | 'all') => {
    if (!start(target, label, packages)) return false
    showUpdate(target)
    return true
  }, [start, showUpdate])

  const continueAsShell = useCallback(async (id: string, target: TerminalTarget) => {
    if (await authorize(target.hostname)) setState((current) => turnIntoShell(current, id))
  }, [authorize])

  /** Closing does not stop an update, so say so. */
  const noteRunning = (ids: string[]) => {
    const tab = latest.current.tabs.find(({ id, kind, target }) => ids.includes(id) && kind === 'update' && isActive(runs[target.id]))
    if (!tab) return
    toast(t('updateGoesOn', { hostname: tab.target.hostname }), {
      action: { label: t('show'), onClick: () => showUpdate(tab.target) },
    })
  }

  const close = (id: string) => {
    noteRunning([id])
    setState((current) => closeTab(current, id))
  }

  const closeAll = () => {
    noteRunning(state.tabs.map(({ id }) => id))
    setState(NO_TABS)
  }

  const open = state.tabs.length > 0
  const shells = state.tabs.filter(({ kind }) => kind === 'shell').length

  // Behind the full screen nothing should be reachable with the keyboard
  useEffect(() => {
    page.current?.toggleAttribute('inert', open && covered)
  }, [open, covered])

  const value = useMemo<TerminalControl>(() => ({
    openTerminal, startUpdate, showUpdate, isUpdating: (machineId) => isActive(runs[machineId]),
  }), [openTerminal, startUpdate, showUpdate, runs])

  return (
    <TerminalContext.Provider value={value}>
      <div ref={page}>{children}</div>
      {open && (
        <TerminalDock
          tabs={state.tabs}
          activeId={state.activeId}
          runs={runs}
          onSelect={(id) => setState((current) => selectTab(current, id))}
          onNew={newShell}
          onCloseTab={close}
          onClose={() => (shells > 1 ? setClosing(true) : closeAll())}
          onCancelUpdate={cancel}
          onContinue={continueAsShell}
          onAuthorize={authorize}
          onCoverChange={setCovered}
        />
      )}
      <ConfirmDialog
        open={closing}
        onClose={() => setClosing(false)}
        onConfirm={closeAll}
        title={t('closeAllTitle')}
        facts={[
          { icon: TerminalSquare, text: t('closeAllShells', { count: shells }) },
          ...(state.tabs.some(({ kind, target }) => kind === 'update' && isActive(runs[target.id]))
            ? [{ icon: Package, text: t('closeAllUpdate') }]
            : []),
        ]}
        confirmLabel={t('closeAll')}
      />
    </TerminalContext.Provider>
  )
}

export function useTerminal(): TerminalControl {
  const control = useContext(TerminalContext)
  if (!control) throw new Error('useTerminal needs a TerminalProvider')
  return control
}
