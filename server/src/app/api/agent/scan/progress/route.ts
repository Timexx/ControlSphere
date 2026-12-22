import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { setScanProgress, clearScanProgress } from '@/lib/scan-progress-store'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const progress = typeof body.progress === 'number' ? Math.max(0, Math.min(100, Math.round(body.progress))) : 0
    const phase = typeof body.phase === 'string' ? body.phase : 'unknown'
    const etaSeconds = typeof body.etaSeconds === 'number' ? Math.max(0, Math.round(body.etaSeconds)) : null
    const startedAt = typeof body.startedAt === 'string' ? body.startedAt : null

    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    realtimeEvents.emitScanProgress(machineId, {
      progress,
      phase,
      etaSeconds,
      startedAt: startedAt || new Date().toISOString()
    })

    // Clear progress if scan failed or completed
    if (phase === 'failed' || (phase === 'finalizing' && progress >= 100)) {
      // Wait a moment before clearing so UI can show completion
      setTimeout(() => {
        clearScanProgress(machineId)
        prisma.scanProgressState.deleteMany({ where: { machineId } }).catch(err => {
          console.error('Failed to clear scan progress state:', err)
        })
      }, 2000)
    } else {
      setScanProgress(machineId, {
        progress,
        phase,
        etaSeconds,
        startedAt: startedAt || new Date().toISOString()
      })
    }

    await prisma.scanProgressState.upsert({
      where: { machineId },
      update: {
        progress,
        phase,
        etaSeconds: etaSeconds ?? null,
        startedAt: startedAt ? new Date(startedAt) : new Date()
      },
      create: {
        machineId,
        progress,
        phase,
        etaSeconds: etaSeconds ?? null,
        startedAt: startedAt ? new Date(startedAt) : new Date()
      }
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error handling scan progress:', error)
    return NextResponse.json({ error: 'Failed to handle scan progress' }, { status: 500 })
  }
}
