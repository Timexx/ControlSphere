/** Maps a machine's OS information to the ecosystem name used by OSV. */

export interface OsInfo {
  id?: string | null
  versionId?: string | null
  idLike?: string | null
  distro?: string | null
  release?: string | null
}

// Older agents send no id, only the PRETTY_NAME of os-release as distro.
// Derivatives are deliberately absent: their version numbers do not match.
const DISTRO_PREFIXES: Array<[RegExp, string]> = [
  [/^debian\b/i, 'debian'],
  [/^raspbian\b/i, 'raspbian'],
  [/^ubuntu\b/i, 'ubuntu'],
  [/^alpine\b/i, 'alpine'],
  [/^rocky\b/i, 'rocky'],
  [/^almalinux\b/i, 'almalinux'],
]

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export function osvEcosystem(os: OsInfo | null | undefined): string | null {
  if (!os) return null
  const distro = text(os.distro)
  const id = text(os.id).toLowerCase() || DISTRO_PREFIXES.find(([re]) => re.test(distro))?.[1]
  if (!id) return null

  // Without a number (testing, sid) there is no matching ecosystem.
  const version =
    text(os.versionId) ||
    distro.match(/\sv?(\d+(?:\.\d+)*)\b/)?.[1] ||
    text(os.release)
  const match = version.match(/^v?(\d+)(?:\.(\d+))?/)
  if (!match) return null
  const [, major, minor] = match

  switch (id) {
    case 'debian':
    case 'raspbian':
      return `Debian:${major}`
    case 'ubuntu': {
      if (!minor) return null
      const lts = Number(major) % 2 === 0 && minor === '04'
      return `Ubuntu:${major}.${minor}${lts ? ':LTS' : ''}`
    }
    case 'alpine':
      return minor ? `Alpine:v${major}.${minor}` : null
    case 'rocky':
      return `Rocky Linux:${major}`
    case 'almalinux':
      return `AlmaLinux:${major}`
    default:
      return null
  }
}

/** Reads the JSON string stored in Machine.osInfo. */
export function parseOsInfo(raw: string | null | undefined): OsInfo | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as OsInfo) : null
  } catch {
    return null
  }
}
