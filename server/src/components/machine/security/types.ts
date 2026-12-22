import type { SecurityCheck } from '@/lib/security-checks'
import type { VulnerabilityCounts } from '@/lib/vulnerability-counts'

/** Answer of /api/vms/<id>/security/summary */
export interface SecuritySummary {
  openEvents: number
  vulnerabilities: VulnerabilityCounts
  checks: SecurityCheck[]
  lastScan: { createdAt: string; updates: number; securityUpdates: number } | null
}
