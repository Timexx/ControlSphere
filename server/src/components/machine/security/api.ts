export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string | null) {
    super(`HTTP ${status}`)
  }
}

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  if (res.status === 401) window.location.href = '/login'
  if (!res.ok) {
    const body: { error?: unknown } | null = await res.json().catch(() => null)
    throw new HttpError(res.status, typeof body?.error === 'string' ? body.error : null)
  }
  return res.json() as Promise<T>
}
