import { describe, expect, it } from 'vitest'
import { formFromConfig, hasStoredPassword, isDirty, parseTime, savePayload, testPayload, type ConfigDto } from '../form'

const config: ConfigDto = {
  smtpHost: 'mail.example.com',
  smtpPort: 465,
  smtpUsername: null,
  smtpPassword: '***',
  smtpFromEmail: 'cs@example.com',
  smtpFromName: 'ControlSphere',
  smtpTls: true,
  smtpVerifyCert: false,
  recipientEmails: 'a@example.com, b@example.com',
  eventSettings: '{"highCve":"off"}',
  digestEnabled: true,
  digestHour: 7,
  digestMinute: 5,
  digestDays: '1,2,3',
  enabled: true,
}

describe('notification form', () => {
  const saved = formFromConfig(config)

  it('never puts the stored password into the field', () => {
    expect(saved.password).toBe('')
    expect(hasStoredPassword(config)).toBe(true)
  })

  it('keeps the stored password when the field is empty', () => {
    expect(savePayload(saved, true).smtpPassword).toBe('***')
    expect(savePayload(saved, false).smtpPassword).toBeNull()
    expect(savePayload({ ...saved, password: 'new' }, true).smtpPassword).toBe('new')
    expect(testPayload(saved, true).smtpPassword).toBeUndefined()
    expect(testPayload({ ...saved, password: 'new' }, true).smtpPassword).toBe('new')
  })

  it('turns the form back into what the API stores', () => {
    expect(savePayload(saved, true)).toMatchObject({
      smtpPort: 465, smtpUsername: null, digestHour: 7, digestMinute: 5, digestDays: '1,2,3',
      eventSettings: { highCve: 'off' },
    })
  })

  it('has old defaults without a config', () => {
    expect(formFromConfig(null)).toMatchObject({ port: '587', time: '08:00', days: [1, 2, 3, 4, 5], enabled: false })
  })

  it('compares effective values', () => {
    expect(isDirty(saved, saved)).toBe(false)
    expect(isDirty({ ...saved, days: [3, 2, 1] }, saved)).toBe(false)
    expect(isDirty({ ...saved, events: { ...saved.events, criticalCve: 'immediate' } }, saved)).toBe(false)
    expect(isDirty({ ...saved, events: { ...saved.events, criticalCve: 'off' } }, saved)).toBe(true)
    expect(isDirty({ ...saved, password: 'x' }, saved)).toBe(true)
  })

  it('reads times', () => {
    expect(parseTime('23:59')).toEqual({ hour: 23, minute: 59 })
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('')).toBeNull()
  })
})
