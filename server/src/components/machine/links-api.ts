import type { MachineLink } from './types'

export interface LinkValues {
  title: string
  url: string
  description?: string | null
}

async function request(machineId: string, method: 'POST' | 'PATCH' | 'DELETE', body: object): Promise<Response> {
  const res = await fetch(`/api/machines/${machineId}/links`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (res.status === 401) window.location.href = '/login'
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res
}

export async function createLink(machineId: string, values: LinkValues): Promise<MachineLink> {
  const res = await request(machineId, 'POST', values)
  return ((await res.json()) as { link: MachineLink }).link
}

export async function saveLink(machineId: string, linkId: string, values: LinkValues): Promise<MachineLink> {
  const res = await request(machineId, 'PATCH', { linkId, title: values.title, url: values.url })
  return ((await res.json()) as { link: MachineLink }).link
}

export async function deleteLink(machineId: string, linkId: string): Promise<void> {
  await request(machineId, 'DELETE', { linkId })
}
