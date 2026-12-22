'use client'

import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { pageQuery, readFilters, type AuditFilters } from './audit-query'

/** The filters live in the address, so that a filtered log can be linked to. */
export function useAuditFilters() {
  const params = useSearchParams()
  const filters = useMemo(() => readFilters(params), [params])

  const update = useCallback((patch: Partial<AuditFilters>) => {
    const query = pageQuery({ ...readFilters(new URLSearchParams(window.location.search)), ...patch })
    window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname)
  }, [])

  return { filters, update }
}
