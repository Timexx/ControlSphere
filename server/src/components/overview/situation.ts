import type { Finding, FindingSeverity, MachineSituation, Situation } from '@/types/overview'

export interface OverviewMachine {
  id: string
  hostname: string
  ip: string
  osInfo: string | null
  agentVersion?: string | null
  status: string
  lastSeen: string
  metrics: Array<{ cpuUsage: number; ramUsage: number; diskUsage: number }>
  /** Live CPU values received since the page was opened */
  history?: number[]
}

export type FirstSentence = 'updates' | 'restart' | 'findings' | 'calm' | 'unknown'

export interface Headline {
  first: { key: FirstSentence; count: number }
  /** null: not known without the situation */
  quiet: number | null
  offline: number
}

export type SshIssue = 'password' | 'root'

export type Task =
  | { id: string; kind: 'updates'; machineIds: string[]; updateCount: number; critical: number }
  | { id: string; kind: 'finding'; machineIds: string[]; finding: Finding; ssh: SshIssue | null }
  | { id: string; kind: 'agent'; machineIds: string[]; allOffline: boolean }

export type MachineTone = 'ok' | 'crit' | 'warn' | 'off'

const RANK: Record<FindingSeverity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 }
const MAX_TASKS = 3

function needs(situation: Situation, known: Set<string>, test: (m: MachineSituation) => boolean): string[] {
  return situation.machines.filter((m) => known.has(m.machineId) && test(m)).map((m) => m.machineId)
}

function severeIds(situation: Situation, known: Set<string>): Set<string> {
  const ids = new Set<string>()
  for (const f of situation.findings) {
    if (RANK[f.severity] < RANK.high) continue
    for (const id of f.machineIds) if (known.has(id)) ids.add(id)
  }
  return ids
}

export function buildHeadline(machines: OverviewMachine[], situation: Situation | null): Headline {
  const offline = machines.filter((m) => m.status !== 'online').length
  if (!situation) return { first: { key: 'unknown', count: 0 }, quiet: null, offline }

  const known = new Set(machines.map((m) => m.id))
  const updates = needs(situation, known, (m) => m.securityUpdates > 0)
  const restart = needs(situation, known, (m) => m.restartPending)
  const severe = severeIds(situation, known)
  const busy = new Set([...updates, ...restart, ...Array.from(severe)])
  const quiet = machines.filter((m) => m.status === 'online' && !busy.has(m.id)).length

  const first: Headline['first'] = updates.length
    ? { key: 'updates', count: updates.length }
    : restart.length
      ? { key: 'restart', count: restart.length }
      : severe.size
        ? { key: 'findings', count: severe.size }
        : { key: 'calm', count: 0 }
  return { first, quiet, offline }
}

export function sshIssue(finding: Finding): SshIssue | null {
  if (finding.type !== 'drift') return null
  if (finding.message.includes('PasswordAuthentication')) return 'password'
  if (finding.message.includes('PermitRootLogin')) return 'root'
  return null
}

export function buildTasks(
  machines: OverviewMachine[],
  situation: Situation | null,
  latestAgent: string | null,
): Task[] {
  const known = new Set(machines.map((m) => m.id))

  const reinstall = machines.filter(
    (m) => !m.agentVersion || (m.status !== 'online' && latestAgent !== null && m.agentVersion !== latestAgent),
  )
  const agent: Task[] = reinstall.length
    ? [{
        id: 'agent',
        kind: 'agent',
        machineIds: reinstall.map((m) => m.id),
        allOffline: reinstall.every((m) => m.status !== 'online'),
      }]
    : []

  if (!situation) return agent

  const open = needs(situation, known, (m) => m.securityUpdates > 0 || m.restartPending)
  const updates: Task[] = open.length
    ? [{
        id: 'updates',
        kind: 'updates',
        machineIds: open,
        updateCount: needs(situation, known, (m) => m.securityUpdates > 0).length,
        critical: situation.critical,
      }]
    : []

  const findings: Task[] = situation.findings
    .map((f) => ({ ...f, machineIds: f.machineIds.filter((id) => known.has(id)) }))
    .filter((f) => RANK[f.severity] >= RANK.medium && f.machineIds.length > 0)
    .sort((a, b) => RANK[b.severity] - RANK[a.severity] || b.machineIds.length - a.machineIds.length)
    .slice(0, MAX_TASKS - updates.length - agent.length)
    .map((finding) => ({
      id: `finding:${finding.type}:${finding.message}`,
      kind: 'finding',
      machineIds: finding.machineIds,
      finding,
      ssh: sshIssue(finding),
    }))

  return [...updates, ...findings, ...agent]
}

export function machineTone(machine: OverviewMachine, situation: Situation | null): MachineTone {
  if (machine.status !== 'online') return 'off'
  if (!situation) return 'ok'
  const own = situation.machines.find((m) => m.machineId === machine.id)
  if (own && own.securityUpdates > 0) return 'crit'
  if (own?.restartPending || severeIds(situation, new Set([machine.id])).size) return 'warn'
  return 'ok'
}

/** Most updates first, the machine that runs ControlSphere itself last. */
export function updateOrder(
  machines: OverviewMachine[],
  situation: Situation,
  ids: string[],
  selfHost: string,
): Array<{ machine: OverviewMachine; state: MachineSituation; self: boolean }> {
  return ids
    .flatMap((id) => {
      const machine = machines.find((m) => m.id === id)
      const state = situation.machines.find((m) => m.machineId === id)
      return machine && state ? [{ machine, state, self: machine.ip === selfHost }] : []
    })
    .sort((a, b) => Number(a.self) - Number(b.self) || b.state.securityUpdates - a.state.securityUpdates)
}

export function isKernelSource(name: string): boolean {
  return name === 'linux' || name.startsWith('linux-signed')
}
