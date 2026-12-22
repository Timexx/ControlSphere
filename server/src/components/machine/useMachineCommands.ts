'use client'

import { createElement, useCallback, useEffect, useRef, useState } from 'react'
import { Clock, Heart, Info, Package, Server, ShieldCheck, TerminalSquare } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRealtime, useRealtimeMessages } from '@/components/RealtimeProvider'
import { useStepUp } from '@/components/StepUpProvider'
import { useToast } from '@/components/ui/Toast'
import { criticalReason, isCriticalCommand } from '@/lib/critical-commands'
import { newRequestId } from '@/lib/request-id'

/** A reboot is over when the machine registers again, not at the next heartbeat. */
const REBOOT_LIMIT_MS = 5 * 60_000
/** The server reports a failed agent update after 6 minutes; this covers a lost message. */
const AGENT_UPDATE_SILENT_MS = 7 * 60_000

/** Which updates to install: security updates, all, or one package */
export type UpdateTarget = 'security' | 'all' | { id: string; name: string }

export type RunKind = 'command' | 'packages' | 'agent'

export interface Run {
  commandId: string
  kind: RunKind
  /** Shown in the command card */
  label: string
}

type Payload =
  | { type: 'execute_command'; command: string }
  | { type: 'update_agent' }
  | { type: 'update_packages'; packages: string[] | 'all' }

interface Active extends Run {
  payload: Payload
  retried: boolean
}

type Confirmation = Parameters<ReturnType<typeof useStepUp>['confirm']>[0]

interface Options {
  machineId: string
  hostname: string
  restartPending: boolean
}

export function useMachineCommands({ machineId, hostname, restartPending }: Options) {
  const t = useTranslations('machinePage.commands')
  const tRemote = useTranslations('remote')
  const toast = useToast()
  const { socket } = useRealtime()
  const { confirm } = useStepUp()
  const [run, setRun] = useState<Run | null>(null)
  const [running, setRunning] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [reboot, setReboot] = useState<{ commandId: string; overdue: boolean } | null>(null)
  const active = useRef<Active | null>(null)
  const preparingRef = useRef(false)
  // The dialog can stay open while the socket reconnects
  const socketRef = useRef(socket)
  socketRef.current = socket
  const rebootId = reboot?.commandId

  useEffect(() => {
    if (!rebootId) return
    const timer = setTimeout(() => setReboot((r) => r && { ...r, overdue: true }), REBOOT_LIMIT_MS)
    return () => clearTimeout(timer)
  }, [rebootId])

  useEffect(() => {
    if (!running || run?.kind !== 'agent') return
    const timer = setTimeout(() => {
      active.current = null
      setRunning(false)
    }, AGENT_UPDATE_SILENT_MS)
    return () => clearTimeout(timer)
  }, [running, run])

  const connected = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) return true
    toast(tRemote('terminal.serverGone'), { tone: 'crit' })
    return false
  }, [toast, tRemote])

  const send = useCallback((payload: Payload, kind: RunKind, label: string, retried = false) => {
    if (!connected()) return
    const commandId = newRequestId(kind === 'command' ? 'cmd' : kind === 'agent' ? 'upd' : 'pkg')
    active.current = { commandId, kind, label, payload, retried }
    setRun({ commandId, kind, label })
    setRunning(true)
    if (payload.type === 'execute_command' && criticalReason(payload.command) === 'power') {
      setReboot({ commandId, overdue: false })
    }
    socketRef.current?.send(JSON.stringify({ ...payload, machineId, commandId }))
  }, [connected, machineId])

  const commandConfirmation = useCallback((command: string): Confirmation => ({
    title: t('command.title'),
    facts: [
      { icon: TerminalSquare, text: createElement('code', { className: 'font-mono break-all' }, command) },
      { icon: Server, text: t('command.scope', { name: hostname }) },
    ],
    confirmLabel: t('command.confirm'),
    danger: true,
  }), [t, hostname])

  const restartConfirmation = useCallback((): Confirmation => ({
    title: t('restart.title', { name: hostname }),
    facts: [
      { icon: Clock, text: t('restart.duration') },
      restartPending
        ? { icon: ShieldCheck, text: t('restart.applies') }
        : { icon: Info, text: t('restart.stops') },
    ],
    confirmLabel: t('restart.confirm'),
    danger: true,
  }), [t, hostname, restartPending])

  const updateConfirmation = useCallback((label: string): Confirmation => ({
    title: t('update.title', { name: hostname }),
    facts: [
      { icon: Package, text: label },
      { icon: Heart, text: t('update.keepsRunning') },
    ],
    confirmLabel: t('update.confirm'),
  }), [t, hostname])

  /** One request at a time, also while a dialog is open or the package list loads. */
  const exclusively = useCallback(async (task: () => Promise<void>) => {
    if (preparingRef.current || active.current) return
    preparingRef.current = true
    setPreparing(true)
    try {
      await task()
    } finally {
      preparingRef.current = false
      setPreparing(false)
    }
  }, [])

  const execute = useCallback((command: string) => exclusively(async () => {
    if (!connected()) return
    if (isCriticalCommand(command)) {
      if (!(await confirm(command === 'reboot' ? restartConfirmation() : commandConfirmation(command)))) return
    }
    send({ type: 'execute_command', command }, 'command', command)
  }), [exclusively, connected, confirm, restartConfirmation, commandConfirmation, send])

  const restart = useCallback(() => void execute('reboot'), [execute])

  const updateAgent = useCallback(() => void exclusively(async () => {
    send({ type: 'update_agent' }, 'agent', t('agentUpdate'))
  }), [exclusively, send, t])

  const installPackages = useCallback((target: UpdateTarget) => void exclusively(async () => {
    if (!connected()) return
    let ids: string[] = []
    if (typeof target === 'object') ids = [target.id]
    else try {
      const res = await fetch(`/api/vms/${machineId}/packages?all=true&status=security_update,update_available`)
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: { packages?: Array<{ id: string; status: string }> } = await res.json()
      ids = (data.packages ?? []).filter((p) => target === 'all' || p.status === 'security_update').map((p) => p.id)
    } catch {
      toast(t('update.loadFailed'), { tone: 'crit' })
      return
    }
    if (!ids.length) {
      toast(t('update.none'))
      return
    }
    const label = typeof target === 'object' ? target.name : t(`update.${target}`, { count: ids.length })
    if (!(await confirm(updateConfirmation(label)))) return
    // "all" is a full upgrade, which may also install new dependencies
    send({ type: 'update_packages', packages: target === 'all' ? 'all' : ids }, 'packages', label)
  }), [exclusively, connected, machineId, confirm, updateConfirmation, send, toast, t])

  const installUpdates = useCallback(() => installPackages('security'), [installPackages])

  const askAgain = useCallback(async (previous: Active) => {
    const { payload, kind, label } = previous
    const confirmation =
      payload.type === 'update_packages' ? updateConfirmation(label)
      : payload.type === 'execute_command'
        ? payload.command === 'reboot' ? restartConfirmation() : commandConfirmation(payload.command)
        : null
    if (confirmation && await confirm(confirmation)) send(payload, kind, label, true)
  }, [confirm, send, updateConfirmation, restartConfirmation, commandConfirmation])

  useRealtimeMessages((data) => {
    if (data.type === 'machine_status_changed') {
      if (data.machineId === machineId && data.status === 'online') setReboot(null)
      return
    }
    const refused = data.type === 'error' && data.requestType !== 'cancel_command'
    if (data.type !== 'command_completed' && !refused) return
    // Only the own command ends the own display
    const own = active.current
    if (!data.commandId) return
    if (refused || data.exitCode !== 0) setReboot((r) => (r?.commandId === data.commandId ? null : r))
    if (!own || own.commandId !== data.commandId) return
    active.current = null
    setRunning(false)
    if (refused && data.code === 'step_up_required' && !own.retried) {
      void askAgain(own)
      return
    }
    // Also after a failure: some packages may have been installed
    if (own.kind === 'packages' && !refused && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'trigger_scan', machineId }))
    }
  }, () => {
    // The end of the run may have been missed; better than blocking every action for good
    active.current = null
    setRunning(false)
  })

  const dismissReboot = useCallback(() => setReboot(null), [])

  return {
    socket,
    run,
    running,
    busy: running || preparing,
    reboot,
    execute,
    restart,
    updateAgent,
    installUpdates,
    installPackages,
    dismissReboot,
  }
}

export type MachineCommands = ReturnType<typeof useMachineCommands>
