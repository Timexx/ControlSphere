export type AddressProblem = 'empty' | 'scheme' | 'path' | 'host'

// The install scripts accept only these characters as host and port
const HOST = /^[A-Za-z0-9._:\[\]-]+$/

export const normalizeAddress = (raw: string): string => raw.trim().replace(/\/+$/, '')

/** Stricter than the server: a path would be dropped from the install scripts without a word. */
export function addressProblem(raw: string): AddressProblem | null {
  const address = normalizeAddress(raw)
  if (!address) return 'empty'
  const match = /^https?:\/\/(.+)$/.exec(address)
  if (!match) return 'scheme'
  const rest = match[1]
  if (/[/?#]/.test(rest)) return 'path'
  if (!HOST.test(rest)) return 'host'
  try {
    new URL(address)
  } catch {
    return 'host'
  }
  return null
}

export type SaveProblem = AddressProblem | 'forbidden' | 'failed'

/** The server answers in English; `code` is its error text. */
export function saveProblem(status: number | null, code: string | null): SaveProblem {
  if (status === 403) return 'forbidden'
  if (code === 'serverUrl is required') return 'empty'
  if (code === 'serverUrl must start with http:// or https://') return 'scheme'
  return 'failed'
}
