'use client'

import { useCallback, useEffect, useState } from 'react'
import { request } from '@/lib/request'

/** Loads again when `version` changes and keeps the old data until then. */
export function useLoad<T>(url: string, version: number) {
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    request<T>(url, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setData(result)
        setFailed(false)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        console.error(`Failed to load ${url}`, error)
        setFailed(true)
      })
    return () => controller.abort()
  }, [url, version, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, failed, retry }
}
