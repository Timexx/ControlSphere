'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type Page<T, M = null> = { items: T[]; next: string | null; meta: M }

type State<T, M> = Page<T, M> & { key: string; pages: number }

/**
 * A list loaded page by page. A new `key` starts over; a new `version` reloads
 * as many pages as are shown, so nothing the user has opened disappears.
 */
export function usePaged<T, M = null>(
  key: string,
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<Page<T, M>>,
  version: number,
) {
  const [state, setState] = useState<State<T, M> | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const fetcher = useRef(fetchPage)
  const current = useRef<State<T, M> | null>(null)
  const controller = useRef<AbortController | null>(null)
  const busy = useRef(true)

  useEffect(() => {
    fetcher.current = fetchPage
  })

  const commit = useCallback((next: State<T, M>) => {
    current.current = next
    setState(next)
  }, [])

  const run = useCallback(async (signal: AbortSignal, work: () => Promise<State<T, M>>) => {
    busy.current = true
    setLoading(true)
    setFailed(false)
    try {
      const next = await work()
      if (signal.aborted) return
      commit(next)
    } catch (error) {
      if (signal.aborted) return
      console.error('Failed to load list', error)
      setFailed(true)
    }
    busy.current = false
    setLoading(false)
  }, [commit])

  useEffect(() => {
    const own = new AbortController()
    controller.current = own
    const wanted = current.current?.key === key ? current.current.pages : 1
    void run(own.signal, async () => {
      let page = await fetcher.current(null, own.signal)
      const items = [...page.items]
      let pages = 1
      while (pages < wanted && page.next !== null) {
        page = await fetcher.current(page.next, own.signal)
        items.push(...page.items)
        pages += 1
      }
      return { key, pages, items, next: page.next, meta: page.meta }
    })
    return () => own.abort()
  }, [key, version, attempt, run])

  const loadMore = useCallback(() => {
    const shown = current.current
    const own = controller.current
    if (!shown || shown.next === null || !own || busy.current) return
    void run(own.signal, async () => {
      const page = await fetcher.current(shown.next, own.signal)
      return { key: shown.key, pages: shown.pages + 1, items: [...shown.items, ...page.items], next: page.next, meta: page.meta }
    })
  }, [run])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  return {
    items: state?.items ?? [],
    next: state?.next ?? null,
    meta: state?.meta ?? null,
    /** What is shown still belongs to the previous key, or nothing was loaded yet */
    stale: state?.key !== key,
    loading,
    failed,
    loadMore,
    retry,
  }
}
