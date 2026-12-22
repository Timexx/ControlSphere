'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Database, Download, Power, RefreshCw, Send, Server, TerminalSquare, Trash2 } from 'lucide-react'
import Button from '@/components/ui/Button'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useTerminal } from '@/components/terminal/TerminalProvider'

interface Props {
  machineId: string
  hostname: string
  online: boolean
  rebooting: boolean
  busy: boolean
  updating: boolean
  /** null: unknown */
  securityUpdates: number | null
  restartPending: boolean
  isWindows: boolean
  agentOutdated: boolean
  isAdmin: boolean
  commandOpen: boolean
  onToggleCommand(): void
  onInstallUpdates(): void
  onRestart(): void
  onUpdateAgent(): void
  onRemove(): void
}

const main = 'h-[50px] w-full min-[600px]:h-[42px] min-[600px]:w-auto'
const other = 'h-11 flex-1 whitespace-nowrap min-[600px]:h-[42px] min-[600px]:flex-none'

export default function MachineActions(props: Props) {
  const t = useTranslations('machinePage.actions')
  const { openTerminal, showUpdate } = useTerminal()
  const { online, rebooting, busy, updating, securityUpdates, restartPending, isWindows } = props
  const unavailable = !online || rebooting
  const target = { id: props.machineId, hostname: props.hostname }
  const install = !updating && !isWindows && securityUpdates !== null && securityUpdates > 0
  const restartFirst = !updating && !install && restartPending && !rebooting

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {updating && (
        <Button variant="primary" icon={TerminalSquare} className={main} onClick={() => showUpdate(target)}>
          {t('showUpdate')}
        </Button>
      )}
      {online && install && (
        <Button variant="primary" icon={Download} className={main} disabled={busy || rebooting} onClick={props.onInstallUpdates}>
          {t('install', { count: securityUpdates })}
        </Button>
      )}
      {online && restartFirst && (
        <Button variant="primary" icon={Power} className={main} disabled={busy} onClick={props.onRestart}>
          {t('restartNow')}
        </Button>
      )}
      <Button
        icon={TerminalSquare}
        className={other}
        disabled={unavailable}
        onClick={() => openTerminal(target)}
      >
        {t('terminal')}
      </Button>
      <Button icon={Send} className={other} aria-expanded={props.commandOpen} disabled={!online} onClick={props.onToggleCommand}>
        {t('command')}
      </Button>
      {!restartFirst && (
        <Button icon={Power} className={other} disabled={unavailable || busy} onClick={props.onRestart}>
          {t('restart')}
        </Button>
      )}
      {props.isAdmin && online && props.agentOutdated && (
        <Button icon={RefreshCw} className={other} disabled={rebooting || busy} onClick={props.onUpdateAgent}>
          {t('updateAgent')}
        </Button>
      )}
      <span className="hidden page-lg:contents">
        <Button variant="ghost" icon={Trash2} onClick={props.onRemove}>{t('remove')}</Button>
      </span>
    </div>
  )
}

export function RemoveMachine({ machineId, hostname, open, onClose }: {
  machineId: string
  hostname: string
  open: boolean
  onClose(): void
}) {
  const t = useTranslations('machinePage.remove')
  const router = useRouter()

  const remove = async () => {
    const res = await fetch(`/api/machines/${machineId}/delete`, { method: 'DELETE' })
    if (res.status === 401) {
      window.location.href = '/login'
      return
    }
    if (!res.ok) throw new Error(res.status === 403 ? t('forbidden') : t('failed'))
    router.push('/')
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={remove}
      title={t('title', { name: hostname })}
      facts={[
        { icon: Database, text: t('data') },
        { icon: Server, text: t('untouched') },
      ]}
      confirmLabel={t('confirm')}
      requireText={hostname}
      danger
    />
  )
}

export function RemoveAtEnd({ hostname, onRemove }: { hostname: string; onRemove(): void }) {
  const t = useTranslations('machinePage.remove')
  return (
    <div className="mt-6 page-lg:hidden">
      <Button variant="ghost" icon={Trash2} full onClick={onRemove}>{t('button', { name: hostname })}</Button>
    </div>
  )
}
