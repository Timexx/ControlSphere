/** Answers of the endpoints behind the overview and the machine page. */

export type PulseKey = 'cpu' | 'ram' | 'disk'

export interface PulseSeries extends Record<PulseKey, Array<number | null>> {
  machineId: string
}

/** 24 hours; every series has one value per bucket, null where the machine did not report. */
export interface Pulse {
  start: string
  bucketMinutes: number
  /** cpu: highest value of the bucket; ram and disk: average. All in percent. */
  series: PulseSeries[]
}

export type FindingSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

/** The same open event on one or more machines. */
export interface Finding {
  type: string
  severity: FindingSeverity
  message: string
  machineIds: string[]
}

export interface MachineSituation {
  machineId: string
  securityUpdates: number
  /** Vulnerabilities an update closes, each CVE once */
  critical: number
  high: number
  /** Updates are installed, but only take effect after a restart */
  restartPending: boolean
  /** Meta package of the kernel, if it has a security update */
  kernel: { from: string; to: string } | null
}

export interface Situation {
  /** Critical vulnerabilities an update closes, each CVE once over all machines */
  critical: number
  /** Source package with most of them, e.g. linux-signed-amd64 */
  topSource: { name: string; critical: number } | null
  machines: MachineSituation[]
  findings: Finding[]
}

export interface SourceVulnerabilities {
  /** Source package */
  name: string
  /** Installed binary packages of it that have a vulnerability */
  packages: string[]
  version: string
  fixedVersion: string
  critical: number
  high: number
  medium: number
  low: number
  unknown: number
  total: number
}

export interface MachineVulnerabilities {
  sources: SourceVulnerabilities[]
  unfixed: { total: number; top: Array<{ name: string; count: number }> }
  restartPending: boolean
}

export interface Vulnerability {
  id: string
  severity: string
  score: number | null
  description: string | null
  fixedVersion: string | null
}

export interface VulnerabilityPage {
  vulnerabilities: Vulnerability[]
  nextCursor: string | null
}

/** GET /api/security/sources: what an update would close, over all machines the user may see. */
export interface SecuritySources {
  /** Distinct vulnerabilities with an update */
  critical: number
  high: number
  total: number
  /** Distinct vulnerabilities without an update on any machine */
  unfixed: number
  sources: SecuritySource[]
}

export interface SecuritySource {
  name: string
  machineIds: string[]
  /** Each vulnerability counted once per source, however many machines have it */
  critical: number
  high: number
  total: number
}
