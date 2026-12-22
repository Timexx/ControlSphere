import { describe, expect, it } from 'vitest'
import type { AuditEntry, AuditPage } from '@/types/audit'
import { collectEntries, detailsText } from '../audit-export'

const page = (count: number, nextCursor: string | null): AuditPage => ({
  entries: Array.from({ length: count }, () => ({}) as AuditEntry), nextCursor, total: 0,
})

describe('audit export', () => {
  it('follows the cursor to the end', async () => {
    const seen: Array<string | null> = []
    const result = await collectEntries(async (cursor) => {
      seen.push(cursor)
      return page(2, cursor ? null : 'a')
    }, 10)
    expect(seen).toEqual([null, 'a'])
    expect(result.entries).toHaveLength(4)
    expect(result.truncated).toBe(false)
  })

  it('stops at the limit and says so', async () => {
    const result = await collectEntries(async () => page(2, 'more'), 4)
    expect(result.entries).toHaveLength(4)
    expect(result.truncated).toBe(true)
  })

  it('writes details as text', () => {
    expect(detailsText(null)).toBe('')
    expect(detailsText({ a: 1 })).toBe('{"a":1}')
  })
})
