import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const events = Array.isArray(body.events) ? body.events : []
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    if (events.length === 0) {
      return NextResponse.json({ inserted: 0 })
    }

    const now = new Date()
    const rows = events.map((evt: any) => {
      const action = typeof evt.action === 'string' ? evt.action : evt.type || 'AGENT_EVENT'
      const severity = typeof evt.severity === 'string' ? evt.severity : 'info'
      const createdAt = evt.timestamp ? new Date(evt.timestamp) : now
      let details: string | undefined

      if (typeof evt.details === 'string') {
        details = evt.details
      } else {
        try {
          details = JSON.stringify(evt.details ?? evt)
        } catch {
          details = undefined
        }
      }

      return {
        machineId,
        action,
        severity,
        details,
        createdAt
      }
    })

    const result = await prisma.auditLog.createMany({
      data: rows
    })

    // Emit real-time events for each audit log
    for (const row of rows) {
      realtimeEvents.emitAuditLog(machineId, {
        id: `temp-${Date.now()}-${Math.random()}`, // Temporary ID for real-time display
        action: row.action,
        severity: row.severity,
        details: row.details || null,
        createdAt: row.createdAt.toISOString()
      })
    }

    return NextResponse.json({ inserted: result.count })
  } catch (error) {
    console.error('Error handling agent audit:', error)
    return NextResponse.json(
      { error: 'Failed to process audit events' },
      { status: 500 }
    )
  }
}
