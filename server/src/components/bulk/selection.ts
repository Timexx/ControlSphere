import { parseOsInfo } from '@/components/machine/types'
import type { Machine } from './types'

export type OsFamily = 'windows' | 'linux' | 'unknown'

export function osFamily(osInfo: string | null): OsFamily {
  const { distro } = parseOsInfo(osInfo)
  if (!distro) return 'unknown'
  return distro.toLowerCase().includes('windows') ? 'windows' : 'linux'
}

export const onlineIds = (machines: Machine[]) => machines.filter((m) => m.status === 'online').map((m) => m.id)

/** A chosen machine that went offline (or was removed) does not count any more. */
export const selectedMachines = (machines: Machine[], chosen: ReadonlySet<string>) =>
  machines.filter((m) => m.status === 'online' && chosen.has(m.id))

export function toggle(chosen: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(chosen)
  if (!next.delete(id)) next.add(id)
  return next
}

export function families(machines: Array<{ osInfo: string | null }>): { windows: boolean; linux: boolean } {
  const found = machines.map((m) => osFamily(m.osInfo))
  return { windows: found.includes('windows'), linux: found.includes('linux') }
}
