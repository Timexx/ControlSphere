import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { realtimeEvents } from '@/lib/realtime-events'
import { refreshSecurityCacheForMachine } from '@/lib/state-cache'
import { guardMachineAccess } from '@/lib/route-guards'

// POST: Mark all open security events as resolved for a machine
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: machineId } = await params
    const guard = await guardMachineAccess(machineId, 'write')
    if (!guard.ok) return guard.response

    // Check if machine exists
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      select: { id: true }
    })

    if (!machine) {
      return NextResponse.json({ error: 'Machine not found' }, { status: 404 })
    }

    // Update all open events to resolved
    const result = await prisma.securityEvent.updateMany({
      where: {
        machineId,
        status: { in: ['open', 'ack'] }
      },
      data: {
        status: 'resolved',
        resolvedAt: new Date(),
        resolvedBy: guard.user.id
      }
    })

    // Update in-memory cache so dashboard cards reflect the new state
    await refreshSecurityCacheForMachine(prisma, machineId)

    // Emit realtime event to notify clients
    if (result.count > 0) {
      realtimeEvents.emitSecurityEventsResolved(machineId, result.count)
    }

    return NextResponse.json({
      success: true,
      resolvedCount: result.count,
      message: `${result.count} Events als gelesen markiert`
    })
  } catch (error) {
    console.error('Error resolving security events:', error)
    return NextResponse.json(
      { error: 'Failed to resolve security events' },
      { status: 500 }
    )
  }
}

// PATCH: Set the status of the given events ({ eventIds }) or of all open ones ({ all: true })
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: machineId } = await params
    const guard = await guardMachineAccess(machineId, 'write')
    if (!guard.ok) return guard.response
    const body = await request.json().catch(() => ({}))
    const all = body?.all === true
    const eventIds: unknown = body?.eventIds
    const status = (body?.status as string) || 'resolved'

    if (!['resolved', 'ack', 'open'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }

    // An empty selection must never mean "everything"
    const validIds = Array.isArray(eventIds) && eventIds.length > 0 && eventIds.every((id) => typeof id === 'string' && id)
    if (all ? eventIds !== undefined : !validIds) {
      return NextResponse.json({ error: 'Provide a non-empty eventIds list or all: true' }, { status: 400 })
    }

    let result
    if (!all) {
      // Update specific events
      result = await prisma.securityEvent.updateMany({
        where: {
          machineId,
          id: { in: eventIds as string[] }
        },
        data: {
          status,
          resolvedAt: status === 'resolved' ? new Date() : null,
          resolvedBy: status === 'resolved' ? guard.user.id : null
        }
      })
    } else {
      // Update all open events
      result = await prisma.securityEvent.updateMany({
        where: {
          machineId,
          status: { in: ['open', 'ack'] }
        },
        data: {
          status,
          resolvedAt: status === 'resolved' ? new Date() : null,
          resolvedBy: status === 'resolved' ? guard.user.id : null
        }
      })
    }

    // Update in-memory cache so dashboard cards reflect the new state
    await refreshSecurityCacheForMachine(prisma, machineId)

    // Emit realtime event if events were resolved
    if (result.count > 0 && status === 'resolved') {
      realtimeEvents.emitSecurityEventsResolved(machineId, result.count)
    }

    return NextResponse.json({
      success: true,
      updatedCount: result.count
    })
  } catch (error) {
    console.error('Error updating security events:', error)
    return NextResponse.json(
      { error: 'Failed to update security events' },
      { status: 500 }
    )
  }
}
