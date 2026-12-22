import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createHash } from 'crypto'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }))
vi.mock('../prisma', () => ({ prisma: { machine: { findUnique: mocks.findUnique } } }))

import { authenticateAgent } from '../agent-auth'

const KEY = 'a'.repeat(64)
const HASH = createHash('sha256').update(KEY).digest('hex')

function request(secret?: string): NextRequest {
  return new NextRequest('http://cs.local/api/agent', {
    method: 'POST',
    headers: secret ? { 'x-agent-secret': secret } : {},
  })
}

async function rejection(req: NextRequest, body: unknown) {
  const result = await authenticateAgent(req, body)
  if (result.ok) throw new Error('expected a rejection')
  return { status: result.response.status, body: await result.response.json() }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === 'm1' ? { secretKeyHash: HASH } : null
  )
})

describe('authenticateAgent', () => {
  it('accepts the right key in the header or in the body', async () => {
    expect(await authenticateAgent(request(KEY), { machineId: 'm1' })).toEqual({ ok: true, machineId: 'm1' })
    expect(await authenticateAgent(request(), { machineId: 'm1', secretKey: KEY })).toEqual({ ok: true, machineId: 'm1' })
  })

  it('answers a wrong key and an unknown machine identically', async () => {
    const wrongKey = await rejection(request('b'.repeat(64)), { machineId: 'm1' })
    const unknown = await rejection(request(KEY), { machineId: 'nope' })
    expect(wrongKey.status).toBe(401)
    expect(unknown).toEqual(wrongKey)
  })

  it('does not accept a plaintext secretKey stored in the database', async () => {
    mocks.findUnique.mockResolvedValue({ secretKey: KEY, secretKeyHash: null })
    expect((await rejection(request(KEY), { machineId: 'm1' })).status).toBe(401)
  })

  it.each([[{}], [{ machineId: '' }], [{ machineId: 42 }], [null]])('answers 400 for body %j', async (body) => {
    expect((await rejection(request(KEY), body)).status).toBe(400)
    expect(mocks.findUnique).not.toHaveBeenCalled()
  })
})
