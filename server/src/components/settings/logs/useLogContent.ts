'use client'

import { useEffect, useState } from 'react'

export type LogProblem = 'gone' | 'failed'

/** The route answers with plain text, so request() does not fit. Mounted once per file. */
export function useLogContent(name: string) {
  const [content, setContent] = useState<string | null>(null)
  const [problem, setProblem] = useState<LogProblem | null>(null)
  const [busy, setBusy] = useState(true)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setBusy(true)
    const load = async () => {
      const res = await fetch(`/api/admin/logs/${encodeURIComponent(name)}`, { cache: 'no-store', signal: controller.signal })
      if (res.status === 401) window.location.href = '/login'
      if (!res.ok) {
        setProblem(res.status === 404 ? 'gone' : 'failed')
      } else {
        const text = await res.text()
        if (controller.signal.aborted) return
        setContent(text)
        setProblem(null)
      }
      setBusy(false)
    }
    load().catch((error) => {
      if (controller.signal.aborted) return
      console.error('Failed to load log file', error)
      setProblem('failed')
      setBusy(false)
    })
    return () => controller.abort()
  }, [name, version])

  return { content, problem, busy, reload: () => setVersion((n) => n + 1) }
}
