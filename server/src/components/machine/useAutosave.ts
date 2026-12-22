'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const DELAY_MS = 800
/** Browsers refuse keepalive requests with a larger body */
const KEEPALIVE_LIMIT = 60_000

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Text that could not be saved yet, kept while the app is open so that leaving the page loses nothing. */
const unsaved = new Map<string, string>()

export function useAutosave(machineId: string, stored: string, onSaved: (notes: string) => void) {
  const [draft, setDraft] = useState(() => unsaved.get(machineId) ?? stored)
  const [state, setState] = useState<SaveState>(() => (unsaved.has(machineId) ? 'error' : 'idle'))
  const latest = useRef(draft)
  const saved = useRef(stored)
  const inFlight = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const notify = useRef(onSaved)
  notify.current = onSaved

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    if (inFlight.current) return inFlight.current
    if (latest.current === saved.current) return Promise.resolve()

    const run = async () => {
      // Typing may continue while a request is on its way
      while (latest.current !== saved.current) {
        const notes = latest.current
        unsaved.set(machineId, notes)
        setState('saving')
        const body = JSON.stringify({ notes })
        const res = await fetch(`/api/machines/${machineId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: new Blob([body]).size < KEEPALIVE_LIMIT,
        })
        // No redirect to the login: it would throw the unsaved text away
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        saved.current = notes
        notify.current(notes)
      }
      unsaved.delete(machineId)
      setState('saved')
    }

    inFlight.current = run()
      .catch(() => {
        unsaved.set(machineId, latest.current)
        setState('error')
      })
      .finally(() => {
        inFlight.current = null
      })
    return inFlight.current
  }, [machineId])

  const change = useCallback((value: string) => {
    latest.current = value
    setDraft(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), DELAY_MS)
  }, [flush])

  // Newer text from the server, as long as nothing local is waiting
  useEffect(() => {
    if (inFlight.current || latest.current !== saved.current) return
    saved.current = stored
    latest.current = stored
    setDraft(stored)
  }, [stored])

  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (latest.current === saved.current) return
      void flush()
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('beforeunload', leave)
      void flush()
    }
  }, [flush])

  return { draft, change, flush, state }
}
