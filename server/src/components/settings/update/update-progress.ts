/** Answer of /api/admin/server-update/check */
export interface UpdateCheck {
  available: boolean
  currentVersion: string
  /** "dev": unknown, nothing to compare with */
  currentSha: string
  latestSha: string
  /** -1: unknown */
  aheadBy: number
  commits: Array<{ sha: string; message: string; date: string; author: string }>
  checkedAt: string
  lastLogPath: string | null
  dismissed: boolean
  unpublished?: boolean
  failed?: boolean
  updateStatus?: { phase: string; code?: string; message?: string } | null
}

export const UPDATE_STEPS = ['load', 'build', 'restart'] as const
export type UpdateStep = (typeof UPDATE_STEPS)[number]

export type Progress =
  | { state: 'running'; step: UpdateStep; reachable: boolean }
  | { state: 'done' }
  | { state: 'failed'; code: string | null; detail: string | null }

/** Phases written by update-system.sh and deploy.sh */
const STEP_OF_PHASE: Record<string, UpdateStep> = {
  pulling: 'load',
  building_agents: 'build',
  building: 'build',
  starting: 'restart',
  health_check: 'restart',
}

export const STARTED: Progress = { state: 'running', step: 'load', reachable: true }

/** `answer` is null while the server does not answer, which is normal: it is stopped during the update. */
export function nextProgress(current: Progress, answer: UpdateCheck | null, startSha: string | null): Progress {
  if (current.state !== 'running') return current
  if (!answer) return current.reachable ? { ...current, reachable: false } : current

  const status = answer.updateStatus
  if (status?.phase === 'completed') return { state: 'done' }
  if (status?.phase === 'failed') return { state: 'failed', code: status.code || null, detail: status.message || null }
  // Without a status file the new version tells
  if (startSha && answer.currentSha !== startSha) return { state: 'done' }
  const step = (status && STEP_OF_PHASE[status.phase]) || current.step
  return step === current.step && current.reachable ? current : { state: 'running', step, reachable: true }
}

export const UPDATE_LIMIT_MS = 20 * 60_000

export interface Started {
  sha: string | null
  at: number
}

/** An update that was running before the page was reloaded, or null. */
export function parseStarted(raw: string | null, now: number): Started | null {
  try {
    const { sha, at } = JSON.parse(raw ?? '')
    if (typeof at !== 'number' || at > now || now - at > UPDATE_LIMIT_MS) return null
    return { sha: typeof sha === 'string' ? sha : null, at }
  } catch {
    return null
  }
}

export type Situation = 'unknown' | 'failed' | 'unpublished' | 'available' | 'current'

export function situationOf(check: UpdateCheck): Situation {
  if (check.currentSha === 'dev') return 'unknown'
  if (check.unpublished) return 'unpublished'
  if (check.available) return 'available'
  return check.failed ? 'failed' : 'current'
}
