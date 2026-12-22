export interface MachineMetric {
  cpuUsage: number
  ramUsage: number
  ramTotal: number
  ramUsed: number
  diskUsage: number
  diskTotal: number
  diskUsed: number
  disks?: Array<{ path: string; usage: number; total: number; used: number }> | null
  uptime: number
}

export interface MachinePort {
  port: number
  proto: string
  service: string
  state: string
}

export interface MachineLink {
  id: string
  title: string
  url: string
  description: string | null
}

export interface Machine {
  id: string
  hostname: string
  ip: string
  osInfo: string | null
  agentVersion: string | null
  status: string
  lastSeen: string
  createdAt: string
  notes: string | null
  metrics: MachineMetric[]
  ports: MachinePort[]
  links: MachineLink[]
}

export type UpdateMachine = (change: (machine: Machine) => Machine) => void

export interface OsInfo {
  distro: string
  release: string
  kernel: string
}

export function parseOsInfo(raw: string | null): OsInfo {
  let data: Record<string, unknown> = {}
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>
  } catch {
    // unknown system
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  return { distro: text(data.distro) || text(data.Distro), release: text(data.release), kernel: text(data.kernel) }
}
