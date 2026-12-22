import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { setScanProgress, clearScanProgress } from '@/lib/scan-progress-store'

// The scan is done when the server has processed the result (see ../route.ts),
// not when the agent has sent it.
const MAX_PROGRESS = 95

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    const progress = typeof body.progress === 'number' ? Math.max(0, Math.min(MAX_PROGRESS, Math.round(body.progress))) : 0
    const phase = typeof body.phase === 'string' ? body.phase.slice(0, 40) : 'unknown'
    const etaSeconds = typeof body.etaSeconds === 'number' ? Math.max(0, Math.round(body.etaSeconds)) : null
    const reportedStart = new Date(typeof body.startedAt === 'string' ? body.startedAt : NaN)
    const startedAt = Number.isNaN(reportedStart.getTime()) ? new Date() : reportedStart

    if (phase === 'failed') {
      clearScanProgress(machineId)
      await prisma.scanProgressState.deleteMany({ where: { machineId } })
    } else {
      setScanProgress(machineId, { progress, phase, etaSeconds, startedAt: startedAt.toISOString() })
      const state = { progress, phase, etaSeconds, startedAt }
      await prisma.scanProgressState.upsert({ where: { machineId }, update: state, create: { machineId, ...state } })
    }
    realtimeEvents.emitScanProgress(machineId, { progress, phase, etaSeconds, startedAt: startedAt.toISOString() })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error handling scan progress:', error)
    return NextResponse.json({ error: 'Failed to handle scan progress' }, { status: 500 })
  }
}
