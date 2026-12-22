export interface TerminalTarget {
  id: string
  hostname: string
}

export interface TerminalTab {
  id: string
  target: TerminalTarget
  /** An update tab shows the output of an update and can become a shell afterwards */
  kind: 'shell' | 'update'
  /** Tells several shells on one machine apart, starts at 1 */
  number: number
}

export interface TabState {
  tabs: TerminalTab[]
  activeId: string | null
}

/** Each shell is a process on the machine */
export const MAX_TABS = 8

export const NO_TABS: TabState = { tabs: [], activeId: null }

function freeNumber(tabs: TerminalTab[], machineId: string): number {
  const used = new Set(tabs.filter((tab) => tab.kind === 'shell' && tab.target.id === machineId).map((tab) => tab.number))
  let number = 1
  while (used.has(number)) number++
  return number
}

/** The shell to return to: the visible one if it belongs to the machine, otherwise the newest. */
export function shellOf({ tabs, activeId }: TabState, machineId: string): TerminalTab | undefined {
  const shells = tabs.filter((tab) => tab.kind === 'shell' && tab.target.id === machineId)
  return shells.find((tab) => tab.id === activeId) ?? shells[shells.length - 1]
}

export const updateTabOf = ({ tabs }: TabState, machineId: string): TerminalTab | undefined =>
  tabs.find((tab) => tab.kind === 'update' && tab.target.id === machineId)

export function selectTab(state: TabState, id: string): TabState {
  return state.activeId !== id && state.tabs.some((tab) => tab.id === id) ? { ...state, activeId: id } : state
}

export function addShell({ tabs, activeId }: TabState, target: TerminalTarget, id: string): TabState {
  if (tabs.length >= MAX_TABS) return { tabs, activeId }
  return { tabs: [...tabs, { id, target, kind: 'shell', number: freeNumber(tabs, target.id) }], activeId: id }
}

/** One update tab per machine. Not limited: what an update does must always be visible. */
export function openUpdateTab(state: TabState, target: TerminalTarget, id: string): TabState {
  const open = updateTabOf(state, target.id)
  if (open) return selectTab(state, open.id)
  return { tabs: [...state.tabs, { id, target, kind: 'update', number: 1 }], activeId: id }
}

export function turnIntoShell(state: TabState, id: string): TabState {
  return {
    ...state,
    tabs: state.tabs.map((tab) => (
      tab.id === id && tab.kind === 'update' ? { ...tab, kind: 'shell', number: freeNumber(state.tabs, tab.target.id) } : tab
    )),
  }
}

/** Closing the visible tab leads to its right neighbour, or to the left one at the end. */
export function closeTab(state: TabState, id: string): TabState {
  const index = state.tabs.findIndex((tab) => tab.id === id)
  if (index < 0) return state
  const tabs = state.tabs.filter((tab) => tab.id !== id)
  if (state.activeId !== id) return { ...state, tabs }
  return { tabs, activeId: (tabs[index] ?? tabs[index - 1])?.id ?? null }
}
