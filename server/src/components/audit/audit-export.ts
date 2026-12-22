import type { AuditEntry, AuditPage } from '@/types/audit'

export const EXPORT_PAGE = 200
export const EXPORT_MAX = 5000

export async function collectEntries(
  fetchPage: (cursor: string | null) => Promise<AuditPage>,
  max = EXPORT_MAX,
): Promise<{ entries: AuditEntry[]; truncated: boolean }> {
  const entries: AuditEntry[] = []
  let cursor: string | null = null
  do {
    const page: AuditPage = await fetchPage(cursor)
    entries.push(...page.entries)
    cursor = page.nextCursor
  } while (cursor !== null && entries.length < max)
  return { entries: entries.slice(0, max), truncated: cursor !== null || entries.length > max }
}

export function detailsText(details: AuditEntry['details']): string {
  if (details === null) return ''
  return typeof details === 'string' ? details : JSON.stringify(details)
}
