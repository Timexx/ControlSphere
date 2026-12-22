export type Dock = 'bottom' | 'right' | 'full'

export interface DockSettings {
  dock: Dock
  /** Position to return to from the full screen */
  back: 'bottom' | 'right'
  height: number
  width: number
}

export const DOCK_KEY = 'controlsphere.terminal'
export const DEFAULT_DOCK: DockSettings = { dock: 'bottom', back: 'bottom', height: 330, width: 520 }

const MIN_HEIGHT = 180
const MIN_WIDTH = 360
/** What stays of the app beside the terminal */
const REST_HEIGHT = 160
const REST_WIDTH = 520
/** Narrower than this there is no room for both side by side */
const SIDE_BY_SIDE = 900

const isDock = (value: unknown): value is Dock => value === 'bottom' || value === 'right' || value === 'full'
const size = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

export function parseDock(raw: string | null): DockSettings {
  try {
    const stored = JSON.parse(raw ?? '')
    return {
      dock: isDock(stored?.dock) ? stored.dock : DEFAULT_DOCK.dock,
      back: stored?.back === 'right' ? 'right' : 'bottom',
      height: size(stored?.height, DEFAULT_DOCK.height),
      width: size(stored?.width, DEFAULT_DOCK.width),
    }
  } catch {
    return DEFAULT_DOCK
  }
}

/** Room for the side column of a page, see the variant "wide" */
export const isCramped = (settings: DockSettings, viewportWidth: number) =>
  settings.dock === 'right' && viewportWidth - settings.width < 1080

export const canDockRight = (viewportWidth: number) => viewportWidth >= SIDE_BY_SIDE

/** What fits into the window; the stored choice is kept for a larger one. */
export function fitDock(settings: DockSettings, viewport: { width: number; height: number }): DockSettings {
  const clamp = (value: number, min: number, max: number) => Math.round(Math.max(min, Math.min(Math.max(min, max), value)))
  return {
    ...settings,
    dock: settings.dock === 'right' && !canDockRight(viewport.width) ? 'bottom' : settings.dock,
    height: clamp(settings.height, Math.min(MIN_HEIGHT, viewport.height), viewport.height - REST_HEIGHT),
    width: clamp(settings.width, MIN_WIDTH, viewport.width - REST_WIDTH),
  }
}
