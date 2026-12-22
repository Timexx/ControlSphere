'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ChevronRight, ServerOff } from 'lucide-react'
import CommandCard from '@/components/machine/CommandCard'
import Details from '@/components/machine/Details'
import Docs from '@/components/machine/Docs'
import Links from '@/components/machine/Links'
import MachineActions, { RemoveAtEnd, RemoveMachine } from '@/components/machine/MachineActions'
import MachineHeading from '@/components/machine/MachineHeading'
import OfflineGuide from '@/components/machine/OfflineGuide'
import Ports from '@/components/machine/Ports'
import Usage from '@/components/machine/Usage'
import MachineSecurity from '@/components/machine/security/MachineSecurity'
import { isAgentOutdated } from '@/components/machine/agent-version'
import { parseOsInfo, type Machine, type UpdateMachine } from '@/components/machine/types'
import { useMachine, type MachineSummary } from '@/components/machine/useMachine'
import { useMachineCommands } from '@/components/machine/useMachineCommands'
import { useSession } from '@/components/SessionProvider'
import { ButtonLink } from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import Skeleton from '@/components/ui/Skeleton'
import TextButton from '@/components/ui/TextButton'

export default function MachinePage() {
  const { id } = useParams<{ id: string }>()
  // A fresh instance per machine, so nothing of the previous one stays on screen
  return <MachineLoader key={id} id={id} />
}

function MachineLoader({ id }: { id: string }) {
  const t = useTranslations('machinePage.page')
  const { machine, state, summary, latestAgentVersion, reload, update } = useMachine(id)

  if (state === 'missing') {
    return (
      <div className="mt-6">
        <EmptyState heading icon={ServerOff} title={t('missingTitle')} text={t('missingText')}>
          <ButtonLink href="/">{t('overview')}</ButtonLink>
        </EmptyState>
      </div>
    )
  }
  if (state === 'error') return <div className="mt-6"><ErrorState text={t('failed')} onRetry={reload} /></div>
  if (!machine) {
    return (
      <div role="status" aria-label={t('loading')} className="mt-6 grid gap-3.5">
        <Skeleton className="h-24" />
        <Skeleton className="h-11" />
        <Skeleton className="h-56" />
      </div>
    )
  }
  return <MachineView machine={machine} summary={summary} latestAgentVersion={latestAgentVersion} update={update} />
}

interface ViewProps {
  machine: Machine
  summary: MachineSummary | null
  latestAgentVersion: string | null
  update: UpdateMachine
}

function MachineView({ machine, summary, latestAgentVersion, update }: ViewProps) {
  const t = useTranslations('machinePage.page')
  const { role } = useSession()
  const canWrite = role === 'admin' || role === 'user'

  // The layout only knows "machine"; with several browser tabs the name matters
  useEffect(() => {
    document.title = `${machine.hostname} · ControlSphere`
  }, [machine.hostname])

  const restartPending = summary?.restartPending ?? false
  const commands = useMachineCommands({ machineId: machine.id, hostname: machine.hostname, restartPending })
  const [commandOpen, setCommandOpen] = useState(false)
  const [removing, setRemoving] = useState(false)

  const online = machine.status === 'online'
  const rebooting = commands.reboot !== null
  const isWindows = parseOsInfo(machine.osInfo).distro.toLowerCase().includes('windows')
  const { updating } = commands
  const agentOutdated = isAgentOutdated(machine.agentVersion, latestAgentVersion)

  // Progress of an agent update belongs on screen without being asked for
  const { run } = commands
  useEffect(() => {
    if (run && run.kind !== 'command') setCommandOpen(true)
  }, [run])

  return (
    <>
      <nav aria-label={t('breadcrumb')} className="mt-4 flex items-center gap-1.5 text-side">
        <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4 min-[600px]:min-h-6">
          {t('overview')}
        </Link>
        <ChevronRight aria-hidden className="h-4 w-4 text-mut" />
        <span aria-current="page" className="break-all">{machine.hostname}</span>
      </nav>
      <MachineHeading machine={machine} summary={summary} rebooting={rebooting} updating={updating} />

      {commands.reboot && (
        <div role="status" className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-card bg-warnbg p-4 text-warn">
          <span>{commands.reboot.overdue ? t('rebootOverdue') : online ? t('goingDown') : t('rebootWaiting')}</span>
          <TextButton onClick={commands.dismissReboot}>{t('dismiss')}</TextButton>
        </div>
      )}

      <Links machine={machine} canWrite={canWrite} update={update} />

      {canWrite && (
        <>
          <MachineActions
            machineId={machine.id}
            hostname={machine.hostname}
            online={online}
            rebooting={rebooting}
            busy={commands.busy}
            updating={updating}
            securityUpdates={summary?.securityUpdates ?? null}
            restartPending={restartPending}
            isWindows={isWindows}
            agentOutdated={agentOutdated}
            isAdmin={role === 'admin'}
            commandOpen={commandOpen}
            onToggleCommand={() => setCommandOpen((open) => !open)}
            onInstallUpdates={commands.installUpdates}
            onRestart={commands.restart}
            onUpdateAgent={commands.updateAgent}
            onRemove={() => setRemoving(true)}
          />
          <CommandCard
            machineId={machine.id}
            hostname={machine.hostname}
            isWindows={isWindows}
            online={online}
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            commands={commands}
          />
        </>
      )}

      {!online && !rebooting && (
        <OfflineGuide hostname={machine.hostname} isWindows={isWindows} reinstall={!machine.agentVersion || agentOutdated} />
      )}
      <Usage machineId={machine.id} online={online} metric={machine.metrics[0]} />

      <MachineSecurity
        machineId={machine.id}
        hostname={machine.hostname}
        online={online}
        canWrite={canWrite}
        isWindows={isWindows}
        restartPending={restartPending}
        onInstall={commands.installPackages}
        busy={commands.busy || rebooting}
        onRestart={commands.restart}
        updating={updating}
      />

      <div className="mt-3.5 grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3.5">
          <Docs
            machineId={machine.id}
            notes={machine.notes ?? ''}
            canWrite={canWrite}
            onSaved={(notes) => update((m) => ({ ...m, notes }))}
          />
        </div>
        <div className="grid min-w-0 gap-3.5">
          <Ports ports={machine.ports} />
          <Details machine={machine} latestAgentVersion={latestAgentVersion} />
        </div>
      </div>

      {canWrite && (
        <>
          <RemoveAtEnd hostname={machine.hostname} onRemove={() => setRemoving(true)} />
          <RemoveMachine machineId={machine.id} hostname={machine.hostname} open={removing} onClose={() => setRemoving(false)} />
        </>
      )}
    </>
  )
}
