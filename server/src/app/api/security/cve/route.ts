import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardRole } from '@/lib/route-guards'
import { getVulnerabilityService } from '@/services/vulnerability-service'

export const dynamic = 'force-dynamic'

async function currentState() {
  const state = await prisma.cveMirrorState.findUnique({ where: { id: 'global' } })
  const run = getVulnerabilityService()?.state()
  const complete = state?.mode === 'osv'
  return {
    status: run?.running ? 'syncing' : state?.status === 'error' ? 'error' : 'idle',
    progress: run?.progress ?? null,
    lastSync: complete ? state.lastSync : null,
    error: state?.error ?? null,
    totalCves: complete ? state.totalCves : null,
  }
}

export async function GET() {
  const guard = await guardRole('read')
  if (!guard.ok) return guard.response
  try {
    return NextResponse.json(await currentState())
  } catch (error) {
    console.error('Failed to read the state of the vulnerability check:', error)
    return NextResponse.json({ status: 'error', lastSync: null, error: 'Failed to read state' }, { status: 500 })
  }
}

/** Starts a check of all machines; it runs in the background. */
export async function POST() {
  const guard = await guardRole('admin')
  if (!guard.ok) return guard.response
  const service = getVulnerabilityService()
  if (!service) {
    return NextResponse.json({ accepted: false, error: 'Server is still starting' }, { status: 503 })
  }
  try {
    const accepted = service.requestAll()
    return NextResponse.json({ accepted, ...(await currentState()) }, { status: 202 })
  } catch (error) {
    console.error('Failed to start the vulnerability check:', error)
    return NextResponse.json({ accepted: false, error: 'Failed to start' }, { status: 500 })
  }
}
