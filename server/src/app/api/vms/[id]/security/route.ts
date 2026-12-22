import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getScanProgress, SCAN_PROGRESS_TTL_MS } from '@/lib/scan-progress-store'
import { loadEventStats } from '@/lib/event-stats'
import { guardMachineAccess } from '@/lib/route-guards'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  try {
    const machine = await prisma.machine.findUnique({
      where: { id },
      select: { id: true, hostname: true, osInfo: true }
    })

    if (!machine) {
      return NextResponse.json({ error: 'Machine not found' }, { status: 404 })
    }

    const [eventStats, auditLogs, lastScan, ports] = await Promise.all([
      loadEventStats(prisma, [id]),
      prisma.auditLog.findMany({
        where: { machineId: id },
        orderBy: { createdAt: 'desc' },
        take: 50
      }),
      prisma.packageScan.findFirst({
        where: { machineId: id },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.port.findMany({
        where: { machineId: id },
        orderBy: { port: 'asc' }
      })
    ])

    let scanProgress = getScanProgress(id)
    if (!scanProgress) {
      // Survives a restart of the server during a scan
      const dbProgress = await prisma.scanProgressState.findFirst({
        where: { machineId: id, updatedAt: { gt: new Date(Date.now() - SCAN_PROGRESS_TTL_MS) } }
      })
      if (dbProgress) {
        scanProgress = {
          progress: dbProgress.progress,
          phase: dbProgress.phase,
          etaSeconds: dbProgress.etaSeconds,
          startedAt: dbProgress.startedAt.toISOString(),
          updatedAt: dbProgress.updatedAt.toISOString()
        }
      }
    }

    return NextResponse.json({
      machine,
      openEvents: eventStats.get(id)?.open ?? 0,
      auditLogs,
      lastScan,
      ports,
      scanProgress
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({
        machine: { id, hostname: null },
        openEvents: 0,
        auditLogs: [],
        lastScan: null,
        scanProgress: null,
        warning: `Database error (${error.code})`
      }, { status: 500 })
    }
    console.error('Error fetching VM security data:', error)
    return NextResponse.json(
      { error: 'Failed to fetch security data' },
      { status: 500 }
    )
  }
}
