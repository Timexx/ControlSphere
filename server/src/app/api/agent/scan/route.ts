import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateAgent } from '@/lib/agent-auth'
import { realtimeEvents } from '@/lib/realtime-events'
import { refreshSecurityCacheForMachine } from '@/lib/state-cache'
import { clearScanProgress } from '@/lib/scan-progress-store'
import { classifyIntegritySeverity } from '@/lib/integrity-severity'
import { shouldIgnoreIntegrityEvent } from '@/lib/integrity-filters'
import { eventFingerprint } from '@/lib/event-fingerprint'
import { closeGoneStates, recordFindings, type Finding } from '@/lib/security-findings'
import { readPackages, syncPackages } from '@/lib/package-sync'
import { readChecks } from '@/lib/security-checks'
import { getVulnerabilityService } from '@/services/vulnerability-service'

const list = (value: unknown): any[] => (Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : [])

function integrityFinding(finding: any): Finding | null {
  const path = typeof finding.targetPath === 'string' && finding.targetPath ? finding.targetPath : undefined
  if (shouldIgnoreIntegrityEvent(path)) return null
  const message = String(finding.message || `Integrity issue detected at ${path || 'unknown path'}`)
  return {
    fingerprint: eventFingerprint('integrity', path ?? message),
    type: 'integrity',
    // The agent has compared these files with the checksums of their packages
    severity: finding.kind === 'package' ? 'low' : classifyIntegritySeverity(path),
    message,
    data: JSON.stringify(finding),
    policyId: finding.policyId || null,
  }
}

function driftFinding(finding: any): Finding {
  const message = String(finding.message || `Config drift detected at ${finding.targetPath || 'unknown path'}`)
  return {
    fingerprint: eventFingerprint('drift', message),
    type: 'drift',
    severity: finding.severity || 'medium',
    message,
    data: JSON.stringify(finding),
    policyId: finding.policyId || null,
  }
}

/** Only sent by older agents; newer ones report logins as they happen. */
function otherFinding(event: any): Finding {
  const type = String(event.type || 'vulnerability')
  const message = String(event.message || 'Security event reported by agent')
  return {
    fingerprint: eventFingerprint(type, (type === 'failed_auth' && event.data?.source_ip) || message),
    type,
    severity: event.severity || 'medium',
    message,
    data: JSON.stringify(event.data || event),
    policyId: event.policyId || null,
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const machineId = body.machineId as string
    const auth = await authenticateAgent(request, body)
    if (!auth.ok) return auth.response

    const packages = readPackages(list(body.packages))
    const checks = readChecks(body.checks)

    const scan = await prisma.packageScan.create({ data: { machineId } })
    // An empty list means that the query failed, not that nothing is installed
    if (packages.length) await syncPackages(prisma, machineId, scan.id, packages)

    const statusCounts = await prisma.vMPackage.groupBy({
      by: ['status'],
      where: { machineId },
      _count: { _all: true }
    })
    const countOf = (status?: string) =>
      statusCounts.reduce((sum, row) => (status && row.status !== status ? sum : sum + row._count._all), 0)
    const summary = {
      total: countOf(),
      updates: countOf('update_available'),
      securityUpdates: countOf('security_update')
    }

    const drift = list(body.configFindings).map(driftFinding)
    const { created, updated } = await recordFindings(prisma, machineId, [
      ...drift,
      ...list(body.integrityFindings).map(integrityFinding).filter((f): f is Finding => f !== null),
      ...list(body.events).map(otherFinding)
    ])
    if (checks?.config?.status === 'ok') {
      await closeGoneStates(prisma, machineId, 'drift', drift.map((f) => f.fingerprint))
    }

    await prisma.packageScan.update({ where: { id: scan.id }, data: { summary: JSON.stringify(summary) } })
    if (checks) {
      await prisma.machine.update({ where: { id: machineId }, data: { securityChecks: JSON.stringify(checks) } })
    }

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

    clearScanProgress(machineId)
    await prisma.scanProgressState.deleteMany({ where: { machineId } })
    realtimeEvents.emitScanCompleted(machineId, scan.id, summary)

    // Runs on its own, the agent does not wait for it
    if (packages.length) getVulnerabilityService()?.requestMachine(machineId)

    return NextResponse.json({
      scanId: scan.id,
      packagesProcessed: packages.length,
      packagesInDatabase: summary.total,
      eventsRecorded: created.length,
      eventsUpdated: updated,
      summary
    })
  } catch (error) {
    console.error('Error handling agent scan:', error)
    return NextResponse.json({ error: 'Failed to process scan payload' }, { status: 500 })
  }
}
