import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { stateCache } from '@/lib/state-cache'
import { getSession } from '@/lib/auth'
import { getAccessibleMachineIds } from '@/lib/authorization'
import { createTtlCache } from '@/lib/ttl-cache'
import { loadEventStats, NO_EVENTS } from '@/lib/event-stats'
import { listChecks, securityStatus } from '@/lib/security-checks'
import { loadVulnerabilityCounts, noVulnerabilities, type VulnerabilityCounts } from '@/lib/vulnerability-counts'

export const dynamic = 'force-dynamic'

// Holds data for ALL machines; per-user filtering happens after reading it
type ScanData = {
  latestScan: Map<string, { createdAt: Date; summary: any }>
  securityUpdates: Map<string, number>
  vulnerabilities: Map<string, VulnerabilityCounts>
  checks: Map<string, { securityChecks: string | null; vulnCheck: string | null }>
}

// Carries an incomplete result past the cache, which never stores rejections
class PartialScanData extends Error {
  constructor(readonly data: ScanData) {
    super('Security overview data is incomplete')
  }
}

const scanDataCache = createTtlCache<ScanData>(15_000)

async function loadScanData(): Promise<ScanData> {
  let complete = true
  const data: ScanData = { latestScan: new Map(), securityUpdates: new Map(), vulnerabilities: new Map(), checks: new Map() }

  const loadLatestScans = async () => {
    // LATERAL + LIMIT 1 walks the [machineId, createdAt] index instead of loading the scan history
    const rows = await prisma.$queryRaw<Array<{ machineId: string; createdAt: Date; summary: string | null }>>`
      SELECT m.id AS "machineId", s.id, s."createdAt", s.summary
      FROM "Machine" m
      CROSS JOIN LATERAL (
        SELECT id, "createdAt", summary
        FROM "PackageScan"
        WHERE "machineId" = m.id
        ORDER BY "createdAt" DESC
        LIMIT 1
      ) s
    `
    for (const row of rows) {
      let summary: any = row.summary
      if (typeof row.summary === 'string') {
        try {
          summary = JSON.parse(row.summary)
        } catch {
          summary = row.summary
        }
      }
      data.latestScan.set(row.machineId, { createdAt: row.createdAt, summary })
    }
  }

  const loadSecurityUpdates = async () => {
    const groups = await prisma.vMPackage.groupBy({
      by: ['machineId'],
      where: { status: 'security_update' },
      _count: { _all: true }
    })
    for (const group of groups) {
      data.securityUpdates.set(group.machineId, group._count._all)
    }
  }

  const loadVulnerabilities = async () => {
    data.vulnerabilities = await loadVulnerabilityCounts(prisma)
  }

  const loadChecks = async () => {
    const machines = await prisma.machine.findMany({ select: { id: true, securityChecks: true, vulnCheck: true } })
    for (const { id, ...checks } of machines) data.checks.set(id, checks)
  }

  const nonFatal = (label: string) => (err: unknown) => {
    complete = false
    console.error(`Error fetching ${label} (non-fatal):`, err)
  }

  await Promise.all([
    loadLatestScans().catch(nonFatal('package scans')),
    loadSecurityUpdates().catch(nonFatal('security update packages')),
    loadVulnerabilities().catch(nonFatal('vulnerability severity breakdown')),
    loadChecks().catch(nonFatal('security checks'))
  ])

  if (!complete) throw new PartialScanData(data)
  return data
}

function getScanData(): Promise<ScanData> {
  return scanDataCache.get('all', loadScanData).catch((err) => {
    if (err instanceof PartialScanData) return err.data
    throw err
  })
}

export async function GET() {
  try {
    const session = await getSession()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const accessibleIds = await getAccessibleMachineIds(session.user.id, (session.user as any).role || 'user')
    const machineWhere = accessibleIds !== 'all' ? { id: { in: accessibleIds } } : {}

    // Machines and open events stay live from the state cache; only scan/package data is cached here
    const cachedMachines = stateCache.ready ? stateCache.getMachines() : null
    // When using cache, filter it client-side if needed
    const filteredCache = cachedMachines && accessibleIds !== 'all'
      ? cachedMachines.filter((m: { id: string }) => (accessibleIds as string[]).includes(m.id))
      : cachedMachines

    const loadFromDb = () => Promise.all([
      prisma.machine.findMany({
        where: machineWhere,
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          hostname: true,
          status: true,
          lastSeen: true
        }
      }),
      loadEventStats(prisma, accessibleIds === 'all' ? undefined : accessibleIds).catch((err) => {
        console.error('Error fetching security events (non-fatal):', err)
        return new Map<string, never>()
      })
    ])

    const [[machines, openEvents], scanData] = await Promise.all([
      filteredCache ? Promise.resolve([filteredCache, null] as const) : loadFromDb(),
      getScanData()
    ])

    const items = machines.map((m) => {
      const events = openEvents?.get(m.id)
        ?? ('openSecurityEvents' in m ? { open: m.openSecurityEvents, highest: m.highestSeverity } : NO_EVENTS)
      const scanInfo = scanData.latestScan.get(m.id)
      const vulns = scanData.vulnerabilities.get(m.id) ?? noVulnerabilities()
      const checks = listChecks(scanData.checks.get(m.id) ?? {})

      return {
        machineId: m.id,
        hostname: m.hostname,
        agentStatus: m.status,
        securityStatus: securityStatus(events, vulns, checks),
        openEvents: events.open,
        highestSeverity: events.highest ?? 'info',
        lastScanAt: scanInfo?.createdAt ?? null,
        summary: scanInfo?.summary ?? null,
        securityUpdates: scanData.securityUpdates.get(m.id) ?? 0,
        vulnerabilities: vulns,
        checks
      }
    })

    return NextResponse.json({ items })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      // Tables not migrated yet – return empty payload instead of failing build/static generation
      return NextResponse.json({ items: [], warning: 'Security tables not initialized yet' })
    }
    console.error('Error fetching security overview:', error)
    return NextResponse.json(
      { error: 'Failed to fetch security overview' },
      { status: 500 }
    )
  }
}
