'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Plus, Server, SunMoon, TerminalSquare, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTerminal } from '@/components/terminal/TerminalProvider'
import { applyTheme } from '@/theme/theme'
import { mayChange, visiblePages, type Role } from './routes'

export interface PaletteEntry {
  id: string
  title: string
  subtitle: string
  icon: LucideIcon
  run: () => void
}

interface ListedMachine {
  id: string
  hostname: string
  ip: string | null
  status: string
}

/** Machines are loaded anew on every opening; the last list stays visible meanwhile. */
export function usePaletteEntries(open: boolean, role: Role | null, onAddMachine: () => void) {
  const t = useTranslations('shell')
  const router = useRouter()
  const { openTerminal } = useTerminal()
  const [machines, setMachines] = useState<ListedMachine[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setFailed(false)
    const load = async () => {
      try {
        const res = await fetch('/api/machines', { cache: 'no-store', signal: controller.signal })
        if (res.status === 401) window.location.href = '/login'
        if (!res.ok) throw new Error(`machines responded with ${res.status}`)
        const data: { machines: ListedMachine[] } = await res.json()
        setMachines(data.machines)
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('Failed to load machines:', error)
        setFailed(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [open])

  const list = machines ?? []
  const change = mayChange(role)

  const entries: PaletteEntry[] = [
    ...list.map((machine) => ({
      id: `machine-${machine.id}`,
      title: machine.hostname,
      subtitle: machine.status === 'offline' ? t('palette.offline') : machine.ip ?? '',
      icon: Server,
      run: () => router.push(`/machine/${machine.id}`),
    })),
    ...list
      .filter((machine) => change && machine.status === 'online')
      .map((machine) => ({
        id: `terminal-${machine.id}`,
        title: t('palette.terminal', { name: machine.hostname }),
        subtitle: t('palette.action'),
        icon: TerminalSquare,
        run: () => void openTerminal({ id: machine.id, hostname: machine.hostname }),
      })),
    ...(change
      ? [{ id: 'add-machine', title: t('menu.addMachine'), subtitle: t('palette.action'), icon: Plus, run: onAddMachine }]
      : []),
    ...visiblePages(role).map(({ section, href }) => ({
      id: `page-${section}`,
      title: t(`nav.${section}`),
      subtitle: t('palette.page'),
      icon: ArrowRight,
      run: () => router.push(href),
    })),
    ...(['light', 'dark', 'system'] as const).map((value) => ({
      id: `appearance-${value}`,
      title: t(`appearance.${value}`),
      subtitle: t('appearance.label'),
      icon: SunMoon,
      run: () => applyTheme(value === 'system' ? undefined : value),
    })),
  ]

  return { entries, loading: machines === null && !failed, failed }
}
