'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpError, request } from '@/lib/request'
import { formFromConfig, hasStoredPassword, savePayload, type ConfigDto, type FormState } from './form'

type Loaded = { saved: FormState; draft: FormState; stored: boolean }

export function useNotificationSettings() {
  const [state, setState] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState<'load' | 'forbidden' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const running = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    setFailed(null)
    request<{ config: ConfigDto | null }>('/api/notification-config', { signal: controller.signal })
      .then(({ config }) => {
        if (controller.signal.aborted) return
        const form = formFromConfig(config)
        setState({ saved: form, draft: form, stored: hasStoredPassword(config) })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        console.error('Failed to load notification settings', error)
        setFailed(error instanceof HttpError && error.status === 403 ? 'forbidden' : 'load')
      })
    return () => controller.abort()
  }, [attempt])

  const change = useCallback((patch: Partial<FormState>) => {
    setState((current) => current && { ...current, draft: { ...current.draft, ...patch } })
  }, [])

  const discard = useCallback(() => {
    setState((current) => current && { ...current, draft: current.saved })
  }, [])

  /** Throws when the server refuses; the draft stays as typed. */
  const save = async () => {
    if (!state || running.current) return false
    running.current = true
    setSaving(true)
    const sent = state.draft
    try {
      const { config } = await request<{ config: ConfigDto }>('/api/notification-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savePayload(sent, state.stored)),
      })
      const saved = formFromConfig(config)
      setState((current) => current && {
        saved,
        // Edits made while the request ran survive it
        draft: current.draft === sent ? saved : current.draft,
        stored: hasStoredPassword(config),
      })
      return true
    } finally {
      running.current = false
      setSaving(false)
    }
  }

  return { state, failed, saving, change, discard, save, retry: () => setAttempt((n) => n + 1) }
}
