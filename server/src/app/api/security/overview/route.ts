import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { stateCache } from '@/lib/state-cache'
import { getSession } from '@/lib/auth'
import { getAccessibleMachineIds } from '@/lib/authorization'
import { createTtlCache } from '@/lib/ttl-cache'

export const dynamic = 'force-dynamic'

const severityRank: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0
}

type VulnCounts = { critical: number; high: number; medium: number; low: number; total: number }

// Holds data for ALL machines; per-user filtering happens after reading it
type ScanData = {
  latestScan: Map<string, { createdAt: Date; summary: any }>
  securityUpdates: Map<string, number>
  vulnerabilities: Map<string, VulnCounts>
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
  const data: ScanData = { latestScan: new Map(), securityUpdates: new Map(), vulnerabilities: new Map() }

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
    // One CVE counts once per machine, no matter how many packages it affects
    const rows = await prisma.$queryRaw<Array<{ machineId: string; severity: string | null; count: number }>>`
      SELECT vm."machineId", lower(c.severity) AS severity, count(DISTINCT vm."cveId")::int AS count
      FROM "VulnerabilityMatch" vm
      JOIN "Cve" c ON c.id = vm."cveId"
      GROUP BY vm."machineId", lower(c.severity)
    `
    for (const row of rows) {
      const entry = data.vulnerabilities.get(row.machineId) || { critical: 0, high: 0, medium: 0, low: 0, total: 0 }
      const key = row.severity === 'critical' || row.severity === 'high' || row.severity === 'medium' ? row.severity : 'low'
      entry[key] += row.count
      entry.total += row.count
      data.vulnerabilities.set(row.machineId, entry)
    }
  }

  const nonFatal = (label: string) => (err: unknown) => {
    complete = false
    console.error(`Error fetching ${label} (non-fatal):`, err)
  }

  await Promise.all([
    loadLatestScans().catch(nonFatal('package scans')),
    loadSecurityUpdates().catch(nonFatal('security update packages')),
    loadVulnerabilities().catch(nonFatal('vulnerability severity breakdown'))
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
      prisma.securityEvent.groupBy({
        by: ['machineId', 'severity'],
        where: { ...machineWhere.id ? { machineId: machineWhere.id } : {}, status: { in: ['open', 'ack'] }, severity: { not: 'low' } },
        _count: { _all: true }
      }).catch((err) => {
        console.error('Error fetching security events (non-fatal):', err)
        return []
      })
    ])

    const [[machines, openEvents], scanData] = await Promise.all([
      filteredCache ? Promise.resolve([filteredCache, []] as const) : loadFromDb(),
      getScanData()
    ])

    const eventSummary = new Map<string, { count: number; highest: string }>()
    if (filteredCache) {
      // Use cached event summaries directly (already filtered to accessible machines)
      for (const m of filteredCache) {
        if (m.openSecurityEvents > 0) {
          eventSummary.set(m.id, { count: m.openSecurityEvents, highest: m.highestSeverity ?? 'info' })
        }
      }
    } else {
      for (const group of openEvents) {
        const current = eventSummary.get(group.machineId) || { count: 0, highest: 'info' }
        current.count += group._count._all
        if (severityRank[group.severity] > (severityRank[current.highest] ?? 0)) {
          current.highest = group.severity
        }
        eventSummary.set(group.machineId, current)
      }
    }

    const items = machines.map((m) => {
      const events = eventSummary.get(m.id) || { count: 0, highest: 'info' }
      const scanInfo = scanData.latestScan.get(m.id)
      let securityStatus: 'good' | 'warn' | 'critical' = 'good'
      if (events.count > 0) {
        securityStatus = events.highest === 'critical' || events.highest === 'high'
          ? 'critical'
          : 'warn'
      }

      const vulns = scanData.vulnerabilities.get(m.id) || { critical: 0, high: 0, medium: 0, low: 0, total: 0 }

      return {
        machineId: m.id,
        hostname: m.hostname,
        agentStatus: m.status,
        securityStatus,
        openEvents: events.count,
        highestSeverity: events.highest,
        lastScanAt: scanInfo?.createdAt ?? null,
        summary: scanInfo?.summary ?? null,
        securityUpdates: scanData.securityUpdates.get(m.id) ?? 0,
        vulnerabilities: vulns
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
