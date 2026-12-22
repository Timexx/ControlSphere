import type { SecurityCheck } from '@/lib/security-checks'

/** Fixed texts of the agent and the server. Anything else is an error message, shown as it is. */
const AGENT_DETAILS: Record<string, string> = {
  'baseline created': 'agent.baselineCreated',
  'no SSH server installed': 'agent.noSshServer',
  'neither journal nor log file found': 'agent.noLoginLog',
  'no supported package manager': 'agent.noPackageManager',
  'not supported on Windows': 'agent.notOnWindows',
  starting: 'agent.starting',
}

/** Key in the namespace securityChecks, or null if the detail has no translation. */
export function checkReasonKey(check: Pick<SecurityCheck, 'id' | 'detail'>, isWindows: boolean): string | null {
  if (!check.detail) return null
  if (check.id !== 'vulnerabilities') return AGENT_DETAILS[check.detail] ?? null
  if (check.detail === 'unsupported_system') return isWindows ? 'reason.unsupportedWindows' : 'reason.unsupportedSystem'
  if (check.detail === 'agent_outdated') return 'reason.agentOutdated'
  return check.detail === 'kernel_not_covered' ? 'reason.kernelNotCovered' : null
}
