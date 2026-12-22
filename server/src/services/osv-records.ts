/** Condensed OSV records and what they mean for an installed package. */

import { severityOf, type Severity } from './cvss'
import { compareDebianVersions } from './debian-version'

export interface OsvRecordData {
  id: string
  summary: string | null
  published: string | null
  severity: Severity
  score: number | null
  /** CVE numbers the record stands for; collective advisories (DSA, DLA, RLSA) have several */
  cves: string[]
  withdrawn: boolean
  affected: Array<{ ecosystem: string; name: string; fixed: string[]; urgency?: string }>
}

export interface PackageVulnerability {
  cveId: string
  severity: Severity
  score: number | null
  summary: string | null
  published: string | null
  /** null = there is no fixed version yet */
  fixedVersion: string | null
}

const SUMMARY_MAX = 1000
const CVE_ID = /^CVE-\d{4}-\d{4,}$/
const OWN_CVE = /^(?:[A-Z]+-)?(CVE-\d{4}-\d{4,})$/

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

// PostgreSQL text cannot hold NUL characters
const clean = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.replace(/\u0000/g, '').trim().slice(0, SUMMARY_MAX) : null

export function condenseRecord(raw: any): OsvRecordData {
  const own = OWN_CVE.exec(raw.id)?.[1]
  const { severity, score } = severityOf(raw.severity)
  return {
    id: raw.id,
    summary: clean(raw.summary) ?? clean(raw.details),
    published: typeof raw.published === 'string' ? raw.published : null,
    severity,
    score,
    cves: own ? [own] : [...new Set([...strings(raw.upstream), ...strings(raw.aliases)].filter((id) => CVE_ID.test(id)))],
    withdrawn: Boolean(raw.withdrawn),
    affected: (Array.isArray(raw.affected) ? raw.affected : [])
      .filter((entry: any) => typeof entry?.package?.name === 'string' && typeof entry.package.ecosystem === 'string')
      .map((entry: any) => ({
        ecosystem: entry.package.ecosystem,
        name: entry.package.name,
        fixed: (entry.ranges ?? [])
          .flatMap((range: any) => range?.events ?? [])
          .map((event: any) => event?.fixed)
          .filter((v: unknown): v is string => typeof v === 'string'),
        ...(entry.ecosystem_specific?.urgency ? { urgency: String(entry.ecosystem_specific.urgency) } : {}),
      })),
  }
}

/** Record that describes a single CVE for the distribution, with its score. */
export function detailId(ecosystem: string, cveId: string): string {
  if (ecosystem.startsWith('Debian:')) return `DEBIAN-${cveId}`
  if (ecosystem.startsWith('Ubuntu:')) return `UBUNTU-${cveId}`
  return cveId
}

const usesDebianVersions = (ecosystem: string) => /^(Debian|Ubuntu):/.test(ecosystem)

function fixedVersionFor(ecosystem: string, version: string, fixed: string[]): string | null {
  if (!usesDebianVersions(ecosystem)) return fixed[fixed.length - 1] ?? null
  const newer = fixed.filter((v) => compareDebianVersions(v, version) > 0).sort(compareDebianVersions)
  return newer[0] ?? null
}

/** The later of two fixes: an advisory may have been corrected by a second one. */
function laterFix(ecosystem: string, a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b
  return usesDebianVersions(ecosystem) && compareDebianVersions(a, b) < 0 ? b : a
}

function urgencySeverity(urgency: string | undefined): Severity {
  const word = urgency?.replace(/\*+$/, '')
  return word === 'high' || word === 'medium' || word === 'low' ? word : 'unknown'
}

/**
 * Turns the advisories OSV reported for a package version into one entry per
 * CVE. OSV has already compared the versions.
 */
export function vulnerabilitiesOf(
  pkg: { ecosystem: string; name: string; version: string },
  ids: Iterable<string>,
  records: ReadonlyMap<string, OsvRecordData>,
): PackageVulnerability[] {
  const { ecosystem, name, version } = pkg
  const entriesOf = (record?: OsvRecordData) =>
    record?.affected.filter((a) => a.ecosystem === ecosystem && a.name === name) ?? []
  const found = new Map<string, PackageVulnerability>()

  for (const id of ids) {
    const record = records.get(id)
    if (!record || record.withdrawn) continue
    const entries = entriesOf(record)
    if (!entries.length) continue
    const fixedVersion = fixedVersionFor(ecosystem, version, entries.flatMap((e) => e.fixed))

    for (const cveId of record.cves.length ? record.cves : [record.id]) {
      const known = found.get(cveId)
      if (known) {
        known.fixedVersion = laterFix(ecosystem, known.fixedVersion, fixedVersion)
        continue
      }
      const detail = records.get(detailId(ecosystem, cveId))
      const details = detail === record ? entries : entriesOf(detail)
      // Debian marks bugs without any security impact this way
      if (details.length && details.every((e) => e.urgency === 'unimportant')) continue

      const rated = [detail, record].find((r) => r && r.severity !== 'unknown')
      found.set(cveId, {
        cveId,
        severity: rated?.severity ?? urgencySeverity((details[0] ?? entries[0]).urgency),
        score: rated?.score ?? null,
        summary: detail?.summary ?? record.summary,
        published: detail?.published ?? record.published,
        fixedVersion,
      })
    }
  }
  return [...found.values()]
}
