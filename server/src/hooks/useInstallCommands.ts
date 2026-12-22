'use client'

import { useEffect, useState } from 'react'

export interface InstallCommands {
  linux: string
  windows: string
  /** The agents reach the server on port 3000, which a firewall may block */
  usesDefaultPort: boolean
}

/** Commands that connect a machine; null while loading, so that no wrong address is ever shown. */
export function useInstallCommands(): InstallCommands | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      let address = window.location.origin
      try {
        const res = await fetch('/api/server-info')
        if (!res.ok) throw new Error(`server-info responded with ${res.status}`)
        const data: { url?: unknown } = await res.json()
        if (typeof data.url !== 'string' || !data.url.trim()) throw new Error('server-info returned no url')
        address = data.url.trim()
      } catch (error) {
        console.error('Failed to load server info:', error)
      }
      if (active) setUrl(address.replace(/\/+$/, ''))
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  if (url === null) return null
  return {
    linux: `curl -fsSL ${url}/install-agent.sh | sudo bash`,
    windows: `irm ${url}/install-agent.ps1 | iex`,
    usesDefaultPort: /:3000(\/|$)/.test(url),
  }
}
