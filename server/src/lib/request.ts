export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string | null) {
    super(`HTTP ${status}`)
  }
}

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  if (res.status === 401) window.location.href = '/login'
  if (!res.ok) {
    const body: { code?: unknown; error?: unknown } | null = await res.json().catch(() => null)
    const code = [body?.code, body?.error].find((value): value is string => typeof value === 'string')
    throw new HttpError(res.status, code ?? null)
  }
  return res.json() as Promise<T>
}
