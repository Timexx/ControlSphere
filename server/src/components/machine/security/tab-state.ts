export const TAB_IDS = ['luecken', 'ereignisse', 'pakete', 'pruefungen', 'verlauf'] as const
export type TabId = (typeof TAB_IDS)[number]

export function tabFromHash(hash: string): TabId | null {
  return TAB_IDS.find((id) => hash === `#${id}`) ?? null
}

export function defaultTab(updateClosesSomething: boolean, openEvents: number): TabId {
  if (updateClosesSomething) return 'luecken'
  return openEvents > 0 ? 'ereignisse' : 'pruefungen'
}

export type VulnFilter = 'critical' | 'high' | 'all'

export function defaultVulnFilter(sources: Array<{ critical: number; high: number }>): VulnFilter {
  if (sources.some((source) => source.critical > 0)) return 'critical'
  return sources.some((source) => source.high > 0) ? 'high' : 'all'
}
