'use client'

import { AlertTriangle, KeyRound, PackageCheck, PlugZap, RefreshCw, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { OverviewMachine, Task } from './situation'
import { useTaskText } from './useTaskText'

interface TasksProps {
  tasks: Task[]
  machines: OverviewMachine[]
  selectedId: string | null
  onSelect(id: string): void
  onHighlight(machineIds: string[] | null): void
}

function look(task: Task): { icon: LucideIcon; tone: string } {
  if (task.kind === 'agent') return { icon: PlugZap, tone: 'text-mut' }
  if (task.kind === 'finding') {
    const severe = task.finding.severity === 'high' || task.finding.severity === 'critical'
    return { icon: task.ssh ? KeyRound : AlertTriangle, tone: severe ? 'text-crit' : 'text-warn' }
  }
  if (task.updateCount === 0) return { icon: RefreshCw, tone: 'text-warn' }
  return { icon: PackageCheck, tone: task.critical > 0 ? 'text-crit' : 'text-warn' }
}

export default function Tasks({ tasks, machines, selectedId, onSelect, onHighlight }: TasksProps) {
  const text = useTaskText(machines)

  return (
    <ul className="grid grid-cols-1 gap-2 page-md:grid-cols-3 page-md:gap-1.5 page-lg:gap-2">
      {tasks.map((task) => {
        const { title, detail } = text(task)
        const { icon: Icon, tone } = look(task)
        return (
          <li key={task.id} className="flex min-w-0">
            <button
              type="button"
              aria-pressed={task.id === selectedId}
              onClick={() => onSelect(task.id)}
              onMouseEnter={() => onHighlight(task.machineIds)}
              onMouseLeave={() => onHighlight(null)}
              onFocus={() => onHighlight(task.machineIds)}
              onBlur={() => onHighlight(null)}
              className={cn(
                'grid w-full grid-cols-[22px_minmax(0,1fr)] content-start gap-x-2.5 gap-y-0.5 rounded-2xl bg-up px-3.5 py-3 text-left transition-colors hover:bg-up2',
                'page-md:grid-cols-1 page-md:px-3 page-lg:grid-cols-[22px_minmax(0,1fr)] page-lg:px-3.5',
                task.id === selectedId && 'ring-[1.5px] ring-inset ring-ink',
              )}
            >
              <Icon aria-hidden className={cn('mt-0.5 h-[18px] w-[18px]', tone)} />
              <span className="break-words text-body font-medium leading-tight">{title}</span>
              <span className="col-start-2 text-side text-mut page-md:col-start-1 page-lg:col-start-2">{detail}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
