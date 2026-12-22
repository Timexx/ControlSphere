export interface Machine {
  id: string
  hostname: string
  ip: string
  status: string
  osInfo: string | null
}

export type JobMode = 'parallel' | 'rolling'
export type JobStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'ABORTED'
export type ExecutionStatus = JobStatus | 'SKIPPED'

export interface Job {
  id: string
  name: string | null
  command: string
  mode: JobMode
  status: JobStatus
  targetType: string
  groupId?: string | null
  targetQuery?: unknown
  totalTargets: number
  strategy?: Partial<Record<'concurrency' | 'batchSize' | 'waitSeconds' | 'stopOnFailurePercent' | 'timeoutSeconds', number>> | null
  createdAt: string
  startedAt?: string | null
  completedAt?: string | null
}

export interface Execution {
  id: string
  machineId: string
  status: ExecutionStatus
  exitCode?: number | null
  output?: string | null
  error?: string | null
  machine?: { id: string; hostname: string; ip: string; status: string } | null
}

export interface JobDetail extends Job {
  executions: Execution[]
}

export interface DryRun {
  total: number
  offline: number
  targets: Array<{ id: string; hostname: string }>
}
