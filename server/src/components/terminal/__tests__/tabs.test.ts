import { describe, expect, it } from 'vitest'
import { addShell, closeTab, MAX_TABS, NO_TABS, openUpdateTab, selectTab, shellOf, turnIntoShell, updateTabOf } from '../tabs'

const deb = { id: 'm1', hostname: 'deb13' }
const web = { id: 'm2', hostname: 'web' }
const names = (state: typeof NO_TABS) => state.tabs.map((tab) => `${tab.target.hostname} ${tab.kind} ${tab.number}`)

describe('terminal tabs', () => {
  it('numbers the shells of each machine and reuses a free number', () => {
    let state = addShell(addShell(addShell(NO_TABS, deb, 'a'), deb, 'b'), web, 'c')
    expect(names(state)).toEqual(['deb13 shell 1', 'deb13 shell 2', 'web shell 1'])
    expect(state.activeId).toBe('c')
    state = addShell(closeTab(state, 'a'), deb, 'd')
    expect(names(state)).toEqual(['deb13 shell 2', 'web shell 1', 'deb13 shell 1'])
  })

  it('keeps shells of other machines open', () => {
    const state = addShell(addShell(NO_TABS, deb, 'a'), web, 'b')
    expect(shellOf(state, 'm1')?.id).toBe('a')
    expect(shellOf(state, 'm3')).toBeUndefined()
  })

  it('returns to the visible shell, otherwise to the newest', () => {
    const state = addShell(addShell(addShell(NO_TABS, deb, 'a'), deb, 'b'), web, 'c')
    expect(shellOf(state, 'm1')?.id).toBe('b')
    expect(shellOf(selectTab(state, 'a'), 'm1')?.id).toBe('a')
  })

  it('has one update tab per machine, also when full', () => {
    let state = NO_TABS
    for (let i = 0; i < MAX_TABS + 2; i++) state = addShell(state, deb, `s${i}`)
    expect(state.tabs).toHaveLength(MAX_TABS)
    state = openUpdateTab(state, deb, 'u1')
    expect(state.activeId).toBe('u1')
    state = openUpdateTab(selectTab(state, 's0'), deb, 'u2')
    expect(state.tabs).toHaveLength(MAX_TABS + 1)
    expect(state.activeId).toBe('u1')
  })

  it('turns an update tab into a shell with its own number', () => {
    const state = turnIntoShell(openUpdateTab(addShell(NO_TABS, deb, 'a'), deb, 'u'), 'u')
    expect(names(state)).toEqual(['deb13 shell 1', 'deb13 shell 2'])
    expect(updateTabOf(state, 'm1')).toBeUndefined()
  })

  it('moves to a neighbour when the visible tab closes', () => {
    const state = addShell(addShell(addShell(NO_TABS, deb, 'a'), deb, 'b'), deb, 'c')
    expect(closeTab(selectTab(state, 'b'), 'b').activeId).toBe('c')
    expect(closeTab(state, 'c').activeId).toBe('b')
    expect(closeTab(state, 'a').activeId).toBe('c')
    expect(closeTab(addShell(NO_TABS, deb, 'a'), 'a')).toEqual(NO_TABS)
  })

  it('ignores unknown tabs', () => {
    const state = addShell(NO_TABS, deb, 'a')
    expect(selectTab(state, 'x')).toBe(state)
    expect(closeTab(state, 'x')).toBe(state)
  })
})
