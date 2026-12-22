'use client'

import { useState, type ReactNode } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import { ButtonLink } from '@/components/ui/Button'
import CodeBlock from '@/components/ui/CodeBlock'
import Dialog from '@/components/ui/Dialog'
import Segmented from '@/components/ui/Segmented'
import Skeleton from '@/components/ui/Skeleton'
import { useInstallCommands } from '@/hooks/useInstallCommands'

type Platform = 'linux' | 'windows'

interface NewMachine {
  id: string
  hostname: string
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[26px_minmax(0,1fr)] gap-3">
      <span aria-hidden className="grid h-[26px] w-[26px] place-items-center rounded-full bg-up2 text-side tabular-nums">
        {number}
      </span>
      <div className="grid min-w-0 gap-2 pt-0.5">{children}</div>
    </li>
  )
}

export default function AddAgentModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('addAgentModal')
  const commands = useInstallCommands()
  const [platform, setPlatform] = useState<Platform>('linux')
  const [joined, setJoined] = useState<NewMachine | null>(null)

  // Sent only for a machine the server did not know before
  useRealtimeMessages((message) => {
    if (message.type !== 'machine_registered') return
    const machine = message.machine as Partial<NewMachine> | undefined
    if (machine?.id && machine.hostname) setJoined({ id: machine.id, hostname: machine.hostname })
  })

  return (
    <Dialog open onClose={onClose} title={t('title')} wide>
      <Segmented<Platform>
        label={t('system')}
        value={platform}
        onChange={setPlatform}
        full
        options={[
          { value: 'linux', label: 'Linux' },
          { value: 'windows', label: 'Windows' },
        ]}
      />

      <ol className="grid gap-4">
        <Step number={1}>
          <p>{t(`steps.${platform}.open`)}</p>
        </Step>
        <Step number={2}>
          <p>{t('steps.run')}</p>
          {commands
            ? <CodeBlock text={commands[platform]} label={t(`steps.${platform}.command`)} />
            : <Skeleton className="h-[52px] rounded-control" />}
        </Step>
        <Step number={3}>
          <p>{t('steps.appears')}</p>
        </Step>
      </ol>

      {(commands?.usesDefaultPort || platform === 'windows') && (
        <ul className="grid gap-1 text-side text-mut">
          {commands?.usesDefaultPort && <li>{t('notes.port')}</li>}
          {platform === 'windows' && <li>{t('notes.windowsService')}</li>}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4">
        <div role="status" className="flex min-w-0 items-center gap-2.5">
          {joined ? (
            <>
              <Check aria-hidden className="h-5 w-5 flex-none text-ok" />
              <span className="[overflow-wrap:anywhere]">{t('connected', { hostname: joined.hostname })}</span>
            </>
          ) : (
            <>
              <Loader2 aria-hidden className="h-5 w-5 flex-none animate-spin text-mut" />
              <span className="text-mut">{t('waiting')}</span>
            </>
          )}
        </div>
        {joined && (
          <ButtonLink href={`/machine/${joined.id}`} variant="primary" onClick={onClose}>
            {t('show')}
          </ButtonLink>
        )}
      </div>
    </Dialog>
  )
}
