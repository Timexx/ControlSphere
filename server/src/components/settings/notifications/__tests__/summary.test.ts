import { describe, expect, it } from 'vitest'
import { formFromConfig } from '../form'
import { daysSummary, serverState, testFailure, unsentCount, type MailLog } from '../summary'

const empty = formFromConfig(null)
const ready = { ...empty, host: 'mail', fromEmail: 'a@b.de' }
const log: MailLog = { id: '1', event: 'test', subject: 's', recipients: 'a@b.de', status: 'failed', error: 'x', createdAt: '' }

describe('notification summary', () => {
  it('rates the mail server', () => {
    expect(serverState(empty, null)).toBe('missing')
    expect(serverState(ready, null)).toBe('ready')
    expect(serverState(ready, [log])).toBe('failing')
  })

  it('counts events that no report will carry', () => {
    expect(unsentCount(empty)).toBeGreaterThan(0)
    expect(unsentCount({ ...empty, digestEnabled: true })).toBe(0)
  })

  it('describes the days', () => {
    expect(daysSummary([1, 2, 3, 4, 5])).toEqual({ kind: 'workdays' })
    expect(daysSummary([0, 1, 2, 3, 4, 5, 6])).toEqual({ kind: 'daily' })
    expect(daysSummary([0, 1])).toEqual({ kind: 'list', keys: ['mon', 'sun'] })
  })

  it('sorts test failures', () => {
    expect(testFailure(422)).toBe('connection')
    expect(testFailure(400)).toBe('incomplete')
    expect(testFailure(null)).toBe('other')
  })
})
