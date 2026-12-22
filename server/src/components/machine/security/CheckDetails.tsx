'use client'

import { useTranslations } from 'next-intl'
import type { SecurityCheckId } from '@/lib/security-checks'
import type { SecuritySummary } from './types'

const LINUX_PATHS = [
  '/etc', '/usr/bin', '/usr/sbin', '/usr/local/bin', '/usr/local/sbin', '/boot', '/usr/lib/systemd/system',
  '/root/.ssh/authorized_keys',
]
const WINDOWS_PATHS = [
  'C:\\Windows\\System32\\drivers\\etc (hosts)',
  'C:\\Windows\\System32\\GroupPolicy',
  'C:\\Windows\\System32\\Tasks',
  'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp',
]
const SSH_RULES = [
  { setting: 'PermitRootLogin yes', severity: 'critical' },
  { setting: 'PermitRootLogin prohibit-password', severity: 'low' },
  { setting: 'PasswordAuthentication yes', severity: 'medium' },
  { setting: 'PermitEmptyPasswords yes', severity: 'critical' },
]

/** What a check looks at and how often. */
export default function CheckDetails({
  id, isWindows, lastScan,
}: {
  id: SecurityCheckId
  isWindows: boolean
  lastScan: SecuritySummary['lastScan']
}) {
  const t = useTranslations('machineSecurity.checks')
  const tShared = useTranslations('machineSecurity')
  const windowsKey = isWindows && (id === 'integrity' || id === 'config' || id === 'logins')

  return (
    <>
      <p className="max-w-[68ch] text-mut">{t(windowsKey ? `aboutWindows.${id}` : `about.${id}`)}</p>
      <p className="max-w-[68ch] text-mut">{t(`interval.${id}`)}</p>
      {id === 'packages' && lastScan && (
        <p className="text-mut">
          {t('lastResult', { updates: lastScan.updates, securityUpdates: lastScan.securityUpdates })}
        </p>
      )}
      {id === 'integrity' && (
        <ul aria-label={t('paths')} className="grid gap-0.5 font-mono text-code [overflow-wrap:anywhere]">
          {(isWindows ? WINDOWS_PATHS : LINUX_PATHS).map((path) => <li key={path}>{path}</li>)}
        </ul>
      )}
      {id === 'config' && !isWindows && (
        <ul aria-label={t('rules')} className="grid gap-0.5">
          {SSH_RULES.map((rule) => (
            <li key={rule.setting}>
              <span className="font-mono text-code">{rule.setting}</span>
              <span className="text-mut">: {tShared(`severity.${rule.severity}`)}</span>
            </li>
          ))}
        </ul>
      )}
      {id === 'vulnerabilities' && <p className="max-w-[68ch] text-mut">{t('coverage')}</p>}
    </>
  )
}
