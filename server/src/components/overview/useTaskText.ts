'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { useFindingText } from './useFindingText'
import type { OverviewMachine, Task } from './situation'

export function useTaskText(machines: OverviewMachine[]) {
  const t = useTranslations('overview.tasks')
  const tSeverity = useTranslations('severity')
  const findingText = useFindingText()
  const formatter = useFormatter()

  return (task: Task): { title: string; detail: string } => {
    const count = task.machineIds.length
    if (task.kind === 'updates') {
      if (task.updateCount === 0) return { title: t('restartTitle'), detail: t('restartDetail') }
      return {
        title: t('updatesTitle', { count: task.updateCount }),
        detail: task.critical > 0 ? t('updatesCritical', { count: task.critical }) : t('updatesDetail'),
      }
    }
    if (task.kind === 'finding') {
      return {
        title: task.ssh ? t(`ssh.${task.ssh}`) : findingText(task.finding).title,
        detail: t('findingDetail', { count, severity: tSeverity(task.finding.severity) }),
      }
    }
    const names = machines.filter((m) => task.machineIds.includes(m.id)).map((m) => m.hostname)
    const list = names.length <= 2 ? String(formatter.list(names)) : t('machines', { count })
    return {
      title: t('agentTitle'),
      detail: task.allOffline ? t('agentOffline', { names: list, count }) : list,
    }
  }
}
