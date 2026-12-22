import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { stateCache } from '@/lib/state-cache'
import { getSession } from '@/lib/auth'
import { loadEventStats, NO_EVENTS } from '@/lib/event-stats'
import { getAccessibleMachineIds, filterMachinesByAccess } from '@/lib/authorization'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    // Get session for role-based filtering
    const session = await getSession()
    const userId = session?.user?.id
    const role = session?.user?.role || 'viewer'
    const accessibleIds = userId
      ? await getAccessibleMachineIds(userId, role as any)
      : []

    // Serve from in-memory cache when warm (~0 ms)
    if (stateCache.ready) {
      let machines = stateCache.getMachines()
      // Sort by createdAt ascending to match DB path ordering
      machines.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

      // Filter by access
      machines = filterMachinesByAccess(machines, accessibleIds)

      const machinesWithSummary = machines.map((m) => ({
        id: m.id,
        hostname: m.hostname,
        ip: m.ip,
        osInfo: m.osInfo,
        agentVersion: m.agentVersion ?? null,
        agentArch: m.agentArch ?? null,
        status: m.status,
        lastSeen: m.lastSeen,
        metrics: m.latestMetric ? [m.latestMetric] : [],
        openSecurityEvents: m.openSecurityEvents,
        highestSeverity: m.highestSeverity,
      }))
      return NextResponse.json({ machines: machinesWithSummary })
    }

    // Fallback: DB query (only before cache is warm)
    const [machines, securityEvents] = await Promise.all([
      prisma.machine.findMany({
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          hostname: true,
          ip: true,
          osInfo: true,
          agentVersion: true,
          agentArch: true,
          status: true,
          lastSeen: true,
          metrics: {
            orderBy: { timestamp: 'desc' },
            take: 1,
            select: {
              cpuUsage: true,
              ramUsage: true,
              ramTotal: true,
              ramUsed: true,
              diskUsage: true,
              diskTotal: true,
              diskUsed: true,
              uptime: true
            }
          }
        }
      }),
      loadEventStats(prisma)
    ])

    if (machines.length === 0) {
      return NextResponse.json({ machines: [] })
    }

    const machinesWithSummary = machines.map((m) => {
      const { open, highest } = securityEvents.get(m.id) ?? NO_EVENTS
      return { ...m, openSecurityEvents: open, highestSeverity: highest }
    })

    // Filter by user access
    const filtered = filterMachinesByAccess(machinesWithSummary, accessibleIds)

    return NextResponse.json({ machines: filtered })
  } catch (error) {
    console.error('Error fetching machines:', error)
    return NextResponse.json(
      { error: 'Failed to fetch machines' },
      { status: 500 }
    )
  }
}
