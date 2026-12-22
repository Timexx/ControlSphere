import { describe, expect, it } from 'vitest'
import { AREA_ACTIONS } from '@/lib/audit-areas'
import de from '@/messages/de/auditLogs'
import en from '@/messages/en/auditLogs'
import type { AuditEntry } from '@/types/audit'
import { KNOWN_FIELDS } from '../audit-details'
import { SENTENCE_ACTIONS, sentenceOf } from '../audit-text'

const entry = (patch: Partial<AuditEntry>): AuditEntry => ({
  id: '1', action: 'LOGIN', severity: 'info', createdAt: '2026-12-22T10:00:00Z',
  username: 'tim', machine: null, details: null, ...patch,
})

describe('audit sentences', () => {
  it('has a sentence for every action of every area in both languages', () => {
    const actions = [...Object.values(AREA_ACTIONS).flat(), 'SERVER_UPDATE_DISMISSED']
    for (const action of actions) {
      expect(SENTENCE_ACTIONS).toContain(action)
      expect(de.entry).toHaveProperty(action)
      expect(en.entry).toHaveProperty(action)
    }
  })

  it('has a label for every known field', () => {
    for (const key of KNOWN_FIELDS) {
      expect(de.fields).toHaveProperty(key)
      expect(en.fields).toHaveProperty(key)
    }
  })

  it('falls back to a neutral text for unknown actions', () => {
    expect(sentenceOf(entry({ action: 'a.b' })).key).toBe('unknownBy')
    expect(sentenceOf(entry({ action: 'constructor', username: null })).key).toBe('unknown')
  })

  it('words a failed sign-in without a name', () => {
    expect(sentenceOf(entry({ action: 'LOGIN_FAILED', username: null })).key).toBe('LOGIN_FAILED_UNKNOWN')
  })

  it('takes names from the details', () => {
    expect(sentenceOf(entry({ action: 'MACHINE_DELETED', details: { hostname: 'web01' } })).target).toBe('web01')
    expect(sentenceOf(entry({ action: 'USER_DELETED', username: null, details: { deletedBy: 'ada', deletedUsername: 'bob' } })))
      .toMatchObject({ user: 'ada', target: 'bob' })
  })
})
