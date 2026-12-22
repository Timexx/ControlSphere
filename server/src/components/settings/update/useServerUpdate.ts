'use client'

import { useCallback, useEffect, useState } from 'react'
import { nextProgress, parseStarted, STARTED, UPDATE_LIMIT_MS, type Progress, type Started, type UpdateCheck } from './update-progress'

const STORE_KEY = 'cs_update_active'
const POLL_MS = 3000

export type StartError = { code: string | null; fixCommand: string | null }

function remember(started: Started | null): void {
  try {
    if (started) localStorage.setItem(STORE_KEY, JSON.stringify(started))
    else localStorage.removeItem(STORE_KEY)
  } catch {
    // Private mode: a reload then forgets the progress, not the update
  }
}

async function check(force = false, signal?: AbortSignal): Promise<UpdateCheck> {
  const res = await fetch(`/api/admin/server-update/check${force ? '?force=true' : ''}`, { cache: 'no-store', signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export function useServerUpdate() {
  const [data, setData] = useState<UpdateCheck | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [checking, setChecking] = useState(false)
  const [started, setStarted] = useState<Started | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [overdue, setOverdue] = useState(false)

  const load = useCallback(async (force = false) => {
    setChecking(true)
    try {
      setData(await check(force))
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    } finally {
      setChecking(false)
    }
  }, [])

  const follow = useCallback((next: Started) => {
    setStarted(next)
    setOverdue(false)
    setProgress(STARTED)
  }, [])

  useEffect(() => {
    let before: Started | null = null
    try {
      before = parseStarted(localStorage.getItem(STORE_KEY), Date.now())
    } catch {
      // Private mode
    }
    if (before) follow(before)
    void load()
  }, [load, follow])

  const running = progress?.state === 'running'
  useEffect(() => {
    if (!running || !started) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      const answer = await check(false, abort.signal).catch(() => null)
      if (abort.signal.aborted) return
      setProgress((current) => current && nextProgress(current, answer, started.sha))
      if (Date.now() - started.at > UPDATE_LIMIT_MS) setOverdue(true)
      timer = setTimeout(poll, POLL_MS)
    }
    timer = setTimeout(poll, POLL_MS)
    return () => {
      abort.abort()
      clearTimeout(timer)
    }
  }, [running, started])

  useEffect(() => {
    if (progress && progress.state !== 'running') remember(null)
  }, [progress])

  /** Null if it has started. The password was confirmed before. */
  const start = useCallback(async (discardLocal: boolean): Promise<StartError | null> => {
    const next: Started = { sha: data?.currentSha ?? null, at: Date.now() }
    try {
      const res = await fetch('/api/admin/server-update/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discardLocal }),
      })
      if (!res.ok) {
        const body: { code?: unknown; fixCommand?: unknown } | null = await res.json().catch(() => null)
        return {
          code: typeof body?.code === 'string' ? body.code : null,
          fixCommand: typeof body?.fixCommand === 'string' ? body.fixCommand : null,
        }
      }
    } catch {
      return { code: 'offline', fixCommand: null }
    }
    remember(next)
    follow(next)
    return null
  }, [data, follow])

  const dismiss = useCallback(async (sha: string) => {
    const res = await fetch('/api/admin/server-update/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha }),
    }).catch(() => null)
    if (res?.ok) setData((current) => current && { ...current, dismissed: true })
    return res?.ok === true
  }, [])

  const close = useCallback(() => {
    remember(null)
    setProgress(null)
    void load(true)
  }, [load])

  return { data, loadFailed, checking, progress, started, overdue, load, start, dismiss, close }
}
