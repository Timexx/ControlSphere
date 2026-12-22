'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import CodeBlock from '@/components/ui/CodeBlock'
import Segmented from '@/components/ui/Segmented'
import Skeleton from '@/components/ui/Skeleton'
import { useInstallCommands } from '@/hooks/useInstallCommands'

export type Platform = 'linux' | 'windows'

export function platformOf(osInfo: string | null): Platform {
  return /windows/i.test(osInfo ?? '') ? 'windows' : 'linux'
}

/** The install command, with a switch if both platforms are offered. */
export default function InstallSteps({ platforms }: { platforms: Platform[] }) {
  const t = useTranslations('overview.install')
  const commands = useInstallCommands()
  const [chosen, setChosen] = useState<Platform>(platforms[0] ?? 'linux')
  const platform = platforms.includes(chosen) ? chosen : (platforms[0] ?? 'linux')

  return (
    <div className="grid w-full min-w-0 gap-2 text-left">
      {platforms.length > 1 && (
        <Segmented<Platform>
          label={t('platform')}
          options={platforms.map((p) => ({ value: p, label: t(p) }))}
          value={platform}
          onChange={setChosen}
        />
      )}
      <p className="text-side text-mut">{t(platform === 'windows' ? 'runWindows' : 'runLinux')}</p>
      {commands
        ? <CodeBlock text={commands[platform]} label={t('command')} />
        : <Skeleton className="h-12 w-full" />}
      {commands?.usesDefaultPort && <p className="text-side text-mut">{t('port')}</p>}
    </div>
  )
}
