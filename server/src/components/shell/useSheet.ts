'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Modal behaviour of the aside on phones: focus, Tab, Escape and no scrolling behind it. */
export function useSheet(open: boolean, onClose: () => void) {
  const [isPhone, setIsPhone] = useState(false)
  const [sheet, setSheet] = useState<HTMLElement | null>(null)
  const close = useRef(onClose)
  const modal = isPhone && open

  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const query = window.matchMedia('(max-width: 599px)')
    const update = () => setIsPhone(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!modal || !sheet) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // One frame later the sheet is no longer invisible and can take the focus
    const frame = requestAnimationFrame(() => sheet.focus({ preventScroll: true }))
    const onKey = (event: globalThis.KeyboardEvent) => {
      // A dialog on top of the sheet handles its own Escape
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const target = event.target as Node
      if (target === document.body || sheet.contains(target)) close.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [modal, sheet])

  const trapTab = (event: KeyboardEvent<HTMLElement>) => {
    // Events of portalled dialogs bubble through here too
    if (!modal || !sheet || event.key !== 'Tab' || !sheet.contains(event.target as Node)) return
    const items = Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null)
    if (!items.length) return
    const current = document.activeElement
    const last = items[items.length - 1]
    if (event.shiftKey && (current === items[0] || current === sheet)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && current === last) {
      event.preventDefault()
      items[0].focus()
    }
  }

  return { modal, sheetRef: setSheet, trapTab }
}
