import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { refreshSecurityCacheForMachine } from '@/lib/state-cache'
import { classifyIntegritySeverity } from '@/lib/integrity-severity'
import { shouldIgnoreIntegrityEvent, extractPathFromMessage } from '@/lib/integrity-filters'
import { eventFingerprint, findEventsByFingerprint, normalizeFingerprint } from '@/lib/event-fingerprint'

interface SecurityEventInput {
  type: string
  severity: string
  message: string
  fingerprint?: string
  data?: Record<string, unknown>
}

const INTEGRITY_COOLDOWN_MS = 30 * 60 * 1000 // 30 minutes to avoid log churn during scans

function describe(event: SecurityEventInput): { path: string | undefined; fingerprint: string } {
  const path = (event.data?.path as string | undefined) || extractPathFromMessage(event.message)
  const sourceIp = event.type === 'failed_auth' ? event.data?.source_ip : undefined
  if (sourceIp) return { path, fingerprint: eventFingerprint('failed_auth', String(sourceIp)) }
  if (event.fingerprint) return { path, fingerprint: normalizeFingerprint(String(event.fingerprint)) }
  return { path, fingerprint: eventFingerprint(event.type, path || event.message) }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const events = Array.isArray(body.events) ? body.events as SecurityEventInput[] : []
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    if (events.length === 0) {
      return NextResponse.json({ success: true, created: 0, updated: 0 })
    }

    let created = 0
    let updated = 0
    let suppressed = 0

    const described = events.map((event) => ({ event, ...describe(event) }))
    const knownEvents = await findEventsByFingerprint(prisma, machineId, described.map((d) => d.fingerprint))

    for (const { event, path: derivedPath, fingerprint } of described) {
      // Smart severity: classify integrity events by path instead of using agent-supplied "high"
      const effectiveSeverity = event.type === 'integrity'
        ? classifyIntegritySeverity(derivedPath)
        : event.severity

      if (event.type === 'integrity' && shouldIgnoreIntegrityEvent(derivedPath)) {
        suppressed++
        continue
      }
      
      const existingEvent = knownEvents.get(fingerprint)

      if (existingEvent) {
        const cooldownActive =
          event.type === 'integrity' &&
          Date.now() - existingEvent.updatedAt.getTime() < INTEGRITY_COOLDOWN_MS

        if (cooldownActive && existingEvent.status === 'open') {
          suppressed++
          continue
        }

        // Check if event was manually acknowledged (ack) or resolved
        // If so, don't reopen it - respect the user's decision
        const shouldStayClosed = existingEvent.status === 'resolved' || existingEvent.status === 'ack'
        const newStatus = shouldStayClosed ? existingEvent.status : 'open'
        
        // Update existing event with new data but preserve user's read status
        await prisma.securityEvent.update({
          where: { id: existingEvent.id },
          data: {
            message: event.message,
            severity: effectiveSeverity,
            data: JSON.stringify({ ...event.data, path: derivedPath, fingerprint }),
            fingerprint,
            status: newStatus,
            updatedAt: new Date()
          }
        })
        updated++
        
        // Don't emit WebSocket event for updates - the event already exists in the UI
        // and emitting would cause duplicate counting
      } else {
        const newEvent = await prisma.securityEvent.create({
          data: {
            machineId,
            type: event.type,
            severity: effectiveSeverity,
            message: event.message,
            data: JSON.stringify({ ...event.data, path: derivedPath, fingerprint }),
            fingerprint,
            status: 'open'
          }
        })
        knownEvents.set(fingerprint, newEvent)
        created++

        // Emit new event
        realtimeEvents.emitSecurityEvent(machineId, {
          id: newEvent.id,
          type: newEvent.type,
          severity: newEvent.severity,
          message: newEvent.message,
          status: 'open',
          createdAt: newEvent.createdAt.toISOString()
        })
      }
    }

    // Refresh in-memory cache so dashboard cards show current event counts
    await refreshSecurityCacheForMachine(prisma, machineId)

    console.log(`Security events processed for ${machineId}: ${created} created, ${updated} updated`)

    return NextResponse.json({
      success: true,
      created,
      updated,
      suppressed
    })
  } catch (error) {
    console.error('Error handling security events:', error)
    return NextResponse.json(
      { error: 'Failed to process security events' },
      { status: 500 }
    )
  }
}
