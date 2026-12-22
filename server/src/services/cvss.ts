/** CVSS base scores from vector strings, following the FIRST specifications. */

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unknown'

type Weights = Record<string, Record<string, number>>

const CIA3 = { H: 0.56, L: 0.22, N: 0 }
const CVSS3: Weights = {
  AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 },
  AC: { L: 0.77, H: 0.44 },
  PR: { N: 0.85, L: 0.62, H: 0.27 },
  UI: { N: 0.85, R: 0.62 },
  S: { U: 0, C: 1 },
  C: CIA3,
  I: CIA3,
  A: CIA3,
}
// Privileges weigh more when the scope changes.
const PR_CHANGED: Record<string, number> = { N: 0.85, L: 0.68, H: 0.5 }

const CIA2 = { N: 0, P: 0.275, C: 0.66 }
const CVSS2: Weights = {
  AV: { L: 0.395, A: 0.646, N: 1 },
  AC: { H: 0.35, M: 0.61, L: 0.71 },
  Au: { M: 0.45, S: 0.56, N: 0.704 },
  C: CIA2,
  I: CIA2,
  A: CIA2,
}

/** Raw values of all base metrics, or null if one is missing, invalid or repeated. */
function baseMetrics(parts: string[], weights: Weights): Record<string, string> | null {
  const values: Record<string, string> = {}
  for (const part of parts) {
    const [name, value] = part.split(':')
    if (!Object.prototype.hasOwnProperty.call(weights, name)) continue
    if (name in values || !Object.prototype.hasOwnProperty.call(weights[name], value ?? '')) return null
    values[name] = value
  }
  return Object.keys(values).length === Object.keys(weights).length ? values : null
}

// Integer arithmetic as in appendix A of the 3.1 specification, to avoid float artefacts.
function roundUp(value: number): number {
  const scaled = Math.round(value * 100000)
  return scaled % 10000 === 0 ? scaled / 100000 : (Math.floor(scaled / 10000) + 1) / 10
}

export function cvss3BaseScore(vector: string): number | null {
  const [prefix, ...parts] = vector.trim().split('/')
  if (prefix !== 'CVSS:3.0' && prefix !== 'CVSS:3.1') return null
  const m = baseMetrics(parts, CVSS3)
  if (!m) return null

  const changed = m.S === 'C'
  const w = (name: string) => CVSS3[name][m[name]]
  const iss = 1 - (1 - w('C')) * (1 - w('I')) * (1 - w('A'))
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15) : 6.42 * iss
  if (impact <= 0) return 0
  const privileges = changed ? PR_CHANGED[m.PR] : w('PR')
  const exploitability = 8.22 * w('AV') * w('AC') * privileges * w('UI')
  return roundUp(Math.min((changed ? 1.08 : 1) * (impact + exploitability), 10))
}

export function cvss2BaseScore(vector: string): number | null {
  const parts = vector.trim().replace(/^CVSS:2\.0\//, '').replace(/^\(|\)$/g, '').split('/')
  const m = baseMetrics(parts, CVSS2)
  if (!m) return null

  const w = (name: string) => CVSS2[name][m[name]]
  const impact = 10.41 * (1 - (1 - w('C')) * (1 - w('I')) * (1 - w('A')))
  if (impact === 0) return 0
  const exploitability = 20 * w('AV') * w('AC') * w('Au')
  return Math.round((0.6 * impact + 0.4 * exploitability - 1.5) * 1.176 * 10) / 10
}

export function severityFromScore(score: number): Severity {
  if (score >= 9) return 'critical'
  if (score >= 7) return 'high'
  if (score >= 4) return 'medium'
  return 'low'
}

function highestScore(
  entries: Array<{ type?: string; score?: string }>,
  type: string,
  fromVector: (vector: string) => number | null,
): number | null {
  let highest: number | null = null
  for (const entry of entries) {
    if (entry?.type !== type || typeof entry.score !== 'string') continue
    const raw = entry.score.trim()
    const score = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : fromVector(raw)
    if (score !== null && score <= 10 && (highest === null || score > highest)) highest = score
  }
  return highest
}

/** Severity of an OSV `severity` array. CVSS v4 is not calculated. */
export function severityOf(
  entries: Array<{ type?: string; score?: string }> | null | undefined,
): { severity: Severity; score: number | null } {
  const list = Array.isArray(entries) ? entries : []
  const score = highestScore(list, 'CVSS_V3', cvss3BaseScore) ?? highestScore(list, 'CVSS_V2', cvss2BaseScore)
  return { severity: score === null ? 'unknown' : severityFromScore(score), score }
}
