import { describe, expect, it } from 'vitest'
import { accountLanguage, checkCredentials, isServerUrl, loginError, serverSaveError, setupError } from '../logic'

const values = { username: 'admin', password: 'test-value', confirmPassword: 'test-value' }

describe('checkCredentials', () => {
  it('needs name and password', () => {
    expect(checkCredentials({ ...values, username: '' }, false)).toEqual({ key: 'missing' })
    expect(checkCredentials({ ...values, password: '' }, false)).toEqual({ key: 'missing' })
  })

  it('looks at the confirmation on first setup only', () => {
    expect(checkCredentials({ ...values, confirmPassword: '' }, false)).toBeNull()
    expect(checkCredentials({ ...values, confirmPassword: '' }, true)).toEqual({ key: 'missing' })
    expect(checkCredentials({ ...values, confirmPassword: 'other' }, true)).toEqual({ key: 'passwordMismatch' })
    expect(checkCredentials(values, true)).toBeNull()
  })
})

describe('loginError', () => {
  it('does not tell an unknown name from a wrong password', () => {
    expect(loginError(401, { error: 'Invalid credentials' })).toEqual({ key: 'wrongCredentials' })
  })

  it('takes the waiting time from the server', () => {
    expect(loginError(429, { retryAfterSeconds: 30 })).toEqual({ key: 'tooManyAttempts', seconds: 30 })
    expect(loginError(429, null)).toEqual({ key: 'tooManyAttempts', seconds: 60 })
  })

  it('maps the other answers', () => {
    expect(loginError(403, null).key).toBe('deactivated')
    expect(loginError(502, null).key).toBe('unreachable')
    expect(loginError(500, null).key).toBe('loginFailed')
  })
})

describe('setupError', () => {
  it('recognises a finished setup', () => {
    expect(setupError(400, { error: 'Setup already completed' }).key).toBe('setupDone')
    expect(setupError(400, { error: 'Username and password are required' }).key).toBe('setupFailed')
    expect(setupError(503, null).key).toBe('unreachable')
  })
})

describe('accountLanguage', () => {
  it('is null without a language', () => {
    expect(accountLanguage({ language: 'de' })).toBe('de')
    expect(accountLanguage({ language: null })).toBeNull()
    expect(accountLanguage(null)).toBeNull()
  })
})

describe('server address', () => {
  it('needs a protocol and a host', () => {
    expect(isServerUrl('http://192.168.10.10:3000')).toBe(true)
    expect(isServerUrl(' https://host.example ')).toBe(true)
    expect(isServerUrl('192.168.10.10:3000')).toBe(false)
    expect(isServerUrl('http://')).toBe(false)
  })

  it('maps the answers of a failed save', () => {
    expect(serverSaveError(400)).toBe('invalid')
    expect(serverSaveError(403)).toBe('forbidden')
    expect(serverSaveError(500)).toBe('saveFailed')
    expect(serverSaveError(504)).toBe('unreachable')
  })
})
