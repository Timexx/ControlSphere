import { isAllowedPassword } from '@/lib/password-rule'

export type AuthErrorKey =
  | 'missing'
  | 'passwordMismatch'
  | 'passwordRule'
  | 'wrongCredentials'
  | 'deactivated'
  | 'tooManyAttempts'
  | 'setupDone'
  | 'loginFailed'
  | 'setupFailed'
  | 'unreachable'

export interface AuthError {
  key: AuthErrorKey
  seconds?: number
}

export interface Credentials {
  username: string
  password: string
  confirmPassword: string
}

export function checkCredentials(values: Credentials, setup: boolean): AuthError | null {
  if (!values.username || !values.password || (setup && !values.confirmPassword)) return { key: 'missing' }
  if (setup && !isAllowedPassword(values.password)) return { key: 'passwordRule' }
  if (setup && values.password !== values.confirmPassword) return { key: 'passwordMismatch' }
  return null
}

// A proxy in front of a server that is down answers with these
const isGatewayError = (status: number) => status === 502 || status === 503 || status === 504

const field = (body: unknown, name: string): unknown =>
  body !== null && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined

/** Server texts are never shown: they are English, and the login must not say more than these keys. */
export function loginError(status: number, body: unknown): AuthError {
  if (status === 429) {
    const seconds = Number(field(body, 'retryAfterSeconds'))
    return { key: 'tooManyAttempts', seconds: seconds > 0 ? Math.ceil(seconds) : 60 }
  }
  if (status === 401) return { key: 'wrongCredentials' }
  if (status === 403) return { key: 'deactivated' }
  if (isGatewayError(status)) return { key: 'unreachable' }
  return { key: 'loginFailed' }
}

export function setupError(status: number, body: unknown): AuthError {
  if (status === 400 && field(body, 'error') === 'Setup already completed') return { key: 'setupDone' }
  if (field(body, 'code') === 'password_rule') return { key: 'passwordRule' }
  if (isGatewayError(status)) return { key: 'unreachable' }
  return { key: 'setupFailed' }
}

/** The language of the account from a successful answer, null if it has none yet. */
export function accountLanguage(body: unknown): string | null {
  const language = field(body, 'language')
  return typeof language === 'string' && language ? language : null
}

export const isServerUrl = (value: string) => /^https?:\/\/.+/.test(value.trim())

export type ServerSaveErrorKey = 'invalid' | 'forbidden' | 'saveFailed' | 'unreachable'

export function serverSaveError(status: number): ServerSaveErrorKey {
  if (status === 400) return 'invalid'
  if (status === 403) return 'forbidden'
  if (isGatewayError(status)) return 'unreachable'
  return 'saveFailed'
}
