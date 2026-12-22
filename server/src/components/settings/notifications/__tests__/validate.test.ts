import { describe, expect, it } from 'vitest'
import { formFromConfig } from '../form'
import { isEmail, parseRecipients, saveErrors, testErrors } from '../validate'

const empty = formFromConfig(null)

describe('notification validation', () => {
  it('splits and checks addresses', () => {
    expect(parseRecipients(' a@b.de, ,c@d.de ')).toEqual(['a@b.de', 'c@d.de'])
    expect(isEmail('ops@server.local')).toBe(true)
    expect(isEmail('a@b.de; c@d.de')).toBe(false)
  })

  it('allows an empty form while switched off', () => {
    expect(saveErrors(empty)).toEqual({})
  })

  it('requires host, sender and recipients when switched on', () => {
    expect(Object.keys(saveErrors({ ...empty, enabled: true })).sort()).toEqual(['fromEmail', 'host', 'recipients'])
  })

  it('names the wrong address', () => {
    expect(saveErrors({ ...empty, recipients: 'a@b.de, nope' }).recipients).toEqual({ problem: 'email', value: 'nope' })
  })

  it('checks port, time and days', () => {
    const errors = saveErrors({ ...empty, port: '70000', time: '', digestEnabled: true, days: [] })
    expect(Object.keys(errors).sort()).toEqual(['days', 'port', 'time'])
  })

  it('needs a complete server for a test', () => {
    expect(testErrors(empty).host?.problem).toBe('required')
  })
})
