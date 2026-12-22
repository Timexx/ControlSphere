import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from './prisma'

type AgentAuthResult = { ok: true; machineId: string } | { ok: false; response: NextResponse }

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest()
}

/**
 * Authenticates an agent request by machine id and pre-shared secret (header
 * `x-agent-secret`, or `secretKey` in the body for older agents).
 *
 * Only the stored hash is compared, in constant time. Unknown machine and
 * wrong secret give the same answer.
 */
export async function authenticateAgent(request: NextRequest, body: any): Promise<AgentAuthResult> {
  const machineId = body?.machineId
  if (typeof machineId !== 'string' || !machineId) {
    return { ok: false, response: NextResponse.json({ error: 'machineId required' }, { status: 400 }) }
  }
  const secret =
    request.headers.get('x-agent-secret') || (typeof body.secretKey === 'string' ? body.secretKey : '')

  const machine = secret
    ? await prisma.machine.findUnique({ where: { id: machineId }, select: { secretKeyHash: true } })
    : null
  const stored = machine?.secretKeyHash ?? ''
  const known = /^[a-f0-9]{64}$/i.test(stored)
  const expected = known ? Buffer.from(stored, 'hex') : Buffer.alloc(32)
  const matches = crypto.timingSafeEqual(sha256(secret), expected)

  if (!secret || !known || !matches) {
    return { ok: false, response: NextResponse.json({ error: 'Invalid agent credentials' }, { status: 401 }) }
  }
  return { ok: true, machineId }
}
