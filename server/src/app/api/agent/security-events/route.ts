import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { refreshSecurityCacheForMachine } from '@/lib/state-cache'
import { classifyIntegritySeverity } from '@/lib/integrity-severity'
import { shouldIgnoreIntegrityEvent, extractPathFromMessage } from '@/lib/integrity-filters'
import { eventFingerprint, normalizeFingerprint } from '@/lib/event-fingerprint'
import { recordFindings, type Finding } from '@/lib/security-findings'

function toFinding(event: any): Finding | null {
  const type = String(event?.type || 'audit')
  const message = String(event?.message || 'Security event reported by agent')
  const data = event?.data && typeof event.data === 'object' ? event.data : {}
  const path = data.path || extractPathFromMessage(message)
  if (type === 'integrity' && shouldIgnoreIntegrityEvent(path)) return null

  const fingerprint = event?.fingerprint
    ? normalizeFingerprint(String(event.fingerprint))
    : eventFingerprint(type, (type === 'failed_auth' && data.source_ip) || path || message)
  return {
    fingerprint,
    type,
    severity: type === 'integrity' ? classifyIntegritySeverity(path) : String(event?.severity || 'medium'),
    message,
    data: JSON.stringify({ ...data, path, fingerprint }),
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    const events: unknown[] = Array.isArray(body.events) ? body.events : []
    const findings = events.map(toFinding).filter((f): f is Finding => f !== null)
    if (!findings.length) {
      return NextResponse.json({ success: true, created: 0, updated: 0, suppressed: events.length })
    }

    const { created, updated } = await recordFindings(prisma, machineId, findings)
    for (const event of created) {
      realtimeEvents.emitSecurityEvent(machineId, {
        id: event.id,
        type: event.type,
        severity: event.severity,
        message: event.message,
        status: 'open',
        createdAt: event.createdAt.toISOString()
      })
    }
    // Refresh in-memory cache so dashboard cards show current event counts
    await refreshSecurityCacheForMachine(prisma, machineId)

    return NextResponse.json({
      success: true,
      created: created.length,
      updated,
      suppressed: events.length - findings.length
    })
  } catch (error) {
    console.error('Error handling security events:', error)
    return NextResponse.json({ error: 'Failed to process security events' }, { status: 500 })
  }
}
