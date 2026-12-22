'use client'

import { useTranslations } from 'next-intl'
import ShellAside from '@/components/shell/ShellAside'
import type { Pulse, Situation } from '@/types/overview'
import MachineInspector from './InspectorMachine'
import { AgentInspector, FindingInspector, UpdatesInspector } from './InspectorTask'
import type { MachineTone, OverviewMachine, Task } from './situation'

export type Subject =
  | { kind: 'task'; task: Task }
  | { kind: 'machine'; machine: OverviewMachine; tone: MachineTone }

interface InspectorProps {
  subject: Subject
  open: boolean
  onClose(): void
  machines: OverviewMachine[]
  situation: Situation | null
  pulse: Pulse | null
}

export default function Inspector({ subject, open, onClose, machines, situation, pulse }: InspectorProps) {
  const t = useTranslations('overview.inspector')

  const content = () => {
    if (subject.kind === 'machine') {
      return <MachineInspector machine={subject.machine} tone={subject.tone} pulse={pulse} />
    }
    const { task } = subject
    if (task.kind === 'agent') return <AgentInspector task={task} machines={machines} />
    if (task.kind === 'finding') return <FindingInspector task={task} machines={machines} />
    return situation ? <UpdatesInspector task={task} machines={machines} situation={situation} /> : null
  }

  return (
    <ShellAside open={open} onClose={onClose} label={t('label')}>
      <div className="flex min-w-0 flex-col gap-[18px]">{content()}</div>
    </ShellAside>
  )
}
