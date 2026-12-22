import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { refreshSecurityCacheForMachine } from '@/lib/state-cache'
import { scanPackages } from '@/services/vulnerability-scanner'
import { triggerCveMirrorOnce } from '@/services/cve-mirror'
import { clearScanProgress } from '@/lib/scan-progress-store'
import { classifyIntegritySeverity } from '@/lib/integrity-severity'
import { shouldIgnoreIntegrityEvent } from '@/lib/integrity-filters'
import { eventFingerprint, findEventsByFingerprint } from '@/lib/event-fingerprint'

const INTEGRITY_COOLDOWN_MS = 15 * 60 * 1000 // 15 minutes
const WRITE_CHUNK = 500
const VULNERABILITY_SUMMARY = eventFingerprint('vulnerability', 'summary')

interface EventCandidate {
  type: string
  policyId: string | null
  severity: string
  message: string
  data: string
  /** Overwrite message, severity and data of the known event */
  refresh?: boolean
  /** Also recognise events that were already resolved */
  matchClosed?: boolean
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const packages = Array.isArray(body.packages) ? body.packages : []
    const configFindings = Array.isArray(body.configFindings) ? body.configFindings : []
    const integrityFindings = Array.isArray(body.integrityFindings) ? body.integrityFindings : []
    const extraEvents = Array.isArray(body.events) ? body.events : []
    const reportedPathsRaw = Array.isArray(body.cveScanPaths)
      ? body.cveScanPaths
      : Array.isArray(body.scanPaths)
        ? body.scanPaths
        : Array.isArray(body.paths)
          ? body.paths
          : []
    const reportedPaths = reportedPathsRaw
      .filter((p: any) => typeof p === 'string')
      .map((p: string) => p.trim())
      .filter(Boolean)
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    const summaryObj = body.summary && typeof body.summary === 'object'
      ? body.summary
      : {
          total: packages.length,
          updates: packages.filter((p: any) => p?.status === 'update_available').length,
          securityUpdates: packages.filter((p: any) => p?.status === 'security_update').length
        }

    const mergedSummary = {
      ...summaryObj,
      paths: Array.isArray(summaryObj?.paths)
        ? summaryObj.paths.filter((p: any) => typeof p === 'string' && p.trim())
        : reportedPaths
    }

    const summary = JSON.stringify(mergedSummary)

    const scan = await prisma.packageScan.create({
      data: {
        machineId,
        summary
      }
    })

    // Collect all package names from current scan for cleanup
    const currentPackageNames = new Set<string>()
    const scanTime = new Date()

    // Batch upserts in a single transaction to avoid N+1
    const upsertOps = []
    for (const pkg of packages) {
      if (!pkg?.name || !pkg?.version) continue
      currentPackageNames.add(pkg.name)
      upsertOps.push(
        prisma.vMPackage.upsert({
          where: {
            machineId_name: {
              machineId,
              name: pkg.name
            }
          },
          update: {
            version: pkg.version,
            manager: pkg.manager || null,
            status: pkg.status || 'installed',
            cveIds: pkg.cveIds ? JSON.stringify(pkg.cveIds) : null,
            lastSeen: scanTime,
            scanId: scan.id
          },
          create: {
            machineId,
            name: pkg.name,
            version: pkg.version,
            manager: pkg.manager || null,
            status: pkg.status || 'installed',
            cveIds: pkg.cveIds ? JSON.stringify(pkg.cveIds) : null,
            scanId: scan.id
          }
        })
      )
    }

    // Execute all upserts in batches of 50 within a transaction
    for (let i = 0; i < upsertOps.length; i += 50) {
      await prisma.$transaction(upsertOps.slice(i, i + 50))
    }

    // Remove packages that were not in this scan (no longer installed)
    // Only delete if we received at least some packages (to avoid accidental wipe on failed scans)
    if (packages.length > 0) {
      const deleted = await prisma.vMPackage.deleteMany({
        where: {
          machineId,
          lastSeen: {
            lt: scanTime
          }
        }
      })
      if (deleted.count > 0) {
        console.log(`Removed ${deleted.count} stale packages for machine ${machineId}`)
      }
    }

    // Update scan summary with actual package count from DB
    const statusCounts = await prisma.vMPackage.groupBy({
      by: ['status'],
      where: { machineId },
      _count: { _all: true }
    })
    let actualPackageCount = 0
    let actualUpdates = 0
    let actualSecurityUpdates = 0
    for (const row of statusCounts) {
      actualPackageCount += row._count._all
      if (row.status === 'update_available') {
        actualUpdates = row._count._all
      } else if (row.status === 'security_update') {
        actualSecurityUpdates = row._count._all
      }
    }

    const actualSummary = {
      ...mergedSummary,
      total: actualPackageCount,
      updates: actualUpdates,
      securityUpdates: actualSecurityUpdates
    }

    // Update the scan with accurate summary
    await prisma.packageScan.update({
      where: { id: scan.id },
      data: { summary: JSON.stringify(actualSummary) }
    })

    const machinePackages = await prisma.vMPackage.findMany({
      where: { machineId },
      select: {
        id: true,
        machineId: true,
        name: true,
        version: true,
        manager: true
      }
    })

    const vulnerabilityResult = await scanPackages(
      machinePackages.map((pkg) => ({
        id: pkg.id,
        machineId: pkg.machineId,
        name: pkg.name,
        version: pkg.version,
        manager: pkg.manager
      }))
    )

    const criticalVulns = vulnerabilityResult.matches.filter((m) => m.severity === 'critical').length
    const highVulns = vulnerabilityResult.matches.filter((m) => m.severity === 'high').length

    // Reduce every reported finding to one candidate per fingerprint, then look up
    // only those instead of loading all events of the machine.
    const candidates = new Map<string, EventCandidate>()

    for (const finding of configFindings) {
      const message = finding.message || `Config drift detected at ${finding.targetPath || 'unknown path'}`
      candidates.set(eventFingerprint('drift', message), {
        type: 'drift',
        policyId: finding.policyId || null,
        severity: finding.severity || 'medium',
        message,
        data: JSON.stringify(finding)
      })
    }

    for (const finding of integrityFindings) {
      const path = typeof finding.targetPath === 'string' && finding.targetPath ? finding.targetPath : undefined
      if (shouldIgnoreIntegrityEvent(path)) continue

      const message = finding.message || `Integrity issue detected at ${path || 'unknown path'}`
      candidates.set(eventFingerprint('integrity', path ?? message), {
        type: 'integrity',
        policyId: finding.policyId || null,
        severity: classifyIntegritySeverity(path),
        message,
        data: JSON.stringify(finding)
      })
    }

    for (const event of extraEvents) {
      const type = event.type || 'vulnerability'
      const message = event.message || 'Security event reported by agent'
      const sourceIp = type === 'failed_auth' ? event.data?.source_ip : undefined
      candidates.set(eventFingerprint(type, sourceIp || message), {
        type,
        policyId: event.policyId || null,
        severity: event.severity || 'medium',
        message,
        data: JSON.stringify(event.data || event),
        // The attempt count changes, so the stored event follows the report. A
        // failed_auth event the user closed is recognised too and stays closed.
        refresh: Boolean(sourceIp),
        matchClosed: Boolean(sourceIp)
      })
    }

    if (criticalVulns + highVulns > 0) {
      candidates.set(VULNERABILITY_SUMMARY, {
        type: 'vulnerability',
        policyId: null,
        severity: criticalVulns > 0 ? 'critical' : 'high',
        message: `Detected ${criticalVulns} critical and ${highVulns} high vulnerabilities`,
        data: JSON.stringify({
          matches: vulnerabilityResult.matches.slice(0, 20),
          critical: criticalVulns,
          high: highVulns
        }),
        refresh: true
      })
    }

    const closable: string[] = []
    const openOnly: string[] = []
    for (const [fingerprint, candidate] of candidates) {
      (candidate.matchClosed ? closable : openOnly).push(fingerprint)
    }
    const known = new Map([
      ...(await findEventsByFingerprint(prisma, machineId, openOnly, ['open', 'ack'])),
      ...(await findEventsByFingerprint(prisma, machineId, closable))
    ])

    const eventsToCreate: Prisma.SecurityEventCreateManyInput[] = []
    const eventsToTouch: string[] = []

    for (const [fingerprint, candidate] of candidates) {
      const { type, policyId, severity, message, data, refresh } = candidate
      const existing = known.get(fingerprint)
      if (!existing) {
        eventsToCreate.push({ machineId, policyId, type, severity, message, data, fingerprint })
      } else if (refresh) {
        await prisma.securityEvent.update({
          where: { id: existing.id },
          data: { severity, message, data, updatedAt: new Date() }
        })
      } else if (type !== 'integrity' || Date.now() - existing.updatedAt.getTime() >= INTEGRITY_COOLDOWN_MS) {
        eventsToTouch.push(existing.id)
      }
    }

    // Update timestamps of existing events that were re-detected
    for (let i = 0; i < eventsToTouch.length; i += WRITE_CHUNK) {
      await prisma.securityEvent.updateMany({
        where: { id: { in: eventsToTouch.slice(i, i + WRITE_CHUNK) } },
        data: { updatedAt: new Date() }
      })
    }

    for (let i = 0; i < eventsToCreate.length; i += WRITE_CHUNK) {
      const createdEvents = await prisma.securityEvent.createManyAndReturn({
        data: eventsToCreate.slice(i, i + WRITE_CHUNK),
        select: { id: true, type: true, severity: true, message: true, createdAt: true }
      })
      for (const newEvent of createdEvents) {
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

    // If we have packages but no CVEs in the database, trigger a CVE mirror sync
    // This solves the chicken-and-egg problem where the mirror runs before any packages exist
    if (packages.length > 0) {
      const cveCount = await prisma.cve.count()
      if (cveCount === 0) {
        console.log(`[scan] First scan with ${packages.length} packages but 0 CVEs — triggering CVE mirror sync`)
        triggerCveMirrorOnce().catch((err) =>
          console.error('Background CVE mirror sync failed:', err)
        )
      }
    }

    // Emit scan completed event for real-time update
    realtimeEvents.emitScanCompleted(machineId, scan.id, actualSummary)
    clearScanProgress(machineId)
    await prisma.scanProgressState.deleteMany({ where: { machineId } })

    return NextResponse.json({
      scanId: scan.id,
      packagesProcessed: packages.length,
      packagesInDatabase: actualSummary.total,
      eventsRecorded: eventsToCreate.length,
      vulnerabilitiesDetected: vulnerabilityResult.matches.length,
      criticalVulnerabilities: criticalVulns,
      highVulnerabilities: highVulns,
      summary: actualSummary
    })
  } catch (error) {
    console.error('Error handling agent scan:', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json(
        { error: 'Database error', code: error.code, message: error.message },
        { status: 500 }
      )
    }
    return NextResponse.json(
      { error: 'Failed to process scan payload' },
      { status: 500 }
    )
  }
}
