const BLOCKED_SCHEMES = /^(javascript|data|vbscript|file|mailto|tel|blob|about):/i

/** A usable http(s) address, or null. Addresses without a scheme get https. */
export function normalizeLinkUrl(input: string): string | null {
  const text = input.trim()
  if (!text || /\s/.test(text) || BLOCKED_SCHEMES.test(text)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname ? withScheme : null
  } catch {
    return null
  }
}

export function linkHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** A name proposed from the address; "App" where the address is only an IP. */
export function linkName(input: string): string {
  const url = normalizeLinkUrl(input)
  if (!url) return ''
  const host = new URL(url).hostname.replace(/^www\./, '')
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return 'App'
  const [name] = host.split('.')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

const WEB_PORTS = [80, 443, 3000, 5000, 8000, 8080, 8081, 8443, 9000]

/** Addresses of open web ports on the machine that no link points to yet. */
export function linkSuggestions(
  ports: Array<{ port: number; proto: string }>,
  machine: { ip: string; hostname: string },
  linked: string[],
): string[] {
  const own = new Set([machine.ip.toLowerCase(), machine.hostname.toLowerCase()])
  const taken = new Set<number>()
  for (const link of linked) {
    try {
      const url = new URL(link)
      if (own.has(url.hostname)) taken.add(Number(url.port) || (url.protocol === 'https:' ? 443 : 80))
    } catch {
      // not an address
    }
  }
  const open = new Set(ports.filter((p) => p.proto.toLowerCase() === 'tcp').map((p) => p.port))
  return WEB_PORTS.filter((port) => open.has(port) && !taken.has(port)).map((port) => {
    const scheme = port === 443 || port === 8443 ? 'https' : 'http'
    const suffix = port === 80 || port === 443 ? '' : `:${port}`
    return `${scheme}://${machine.ip}${suffix}`
  })
}
