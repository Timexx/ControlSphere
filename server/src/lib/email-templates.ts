/**
 * The events that can be mailed and the three kinds of mail: immediate, report
 * and test. Content is built in ./email/, the one template is ./email/render.ts.
 * The settings page imports this file, so nothing here may need the database.
 */

import { buildImmediate, buildTest, type ImmediateInput } from './email/immediate'
import type { RenderedMail } from './email/model'
import { renderMail } from './email/render'
import { buildReport, type ReportInput } from './email/report'

export type NotificationEventKey =
  | 'criticalCve'
  | 'highCve'
  | 'securityEvent'
  | 'integrityViolation'
  | 'eventsResolved'
  | 'agentRegistered'
  | 'agentOffline'
  | 'machineDeleted'
  | 'scanCompleted'
  | 'serverUpdateAvailable'
  | 'machineUpdatesAvailable'
  | 'userCreated'
  | 'userRoleChanged'
  | 'loginBlocked'
  | 'bulkJobCompleted'

export type NotificationMode = 'immediate' | 'digest' | 'off'

export interface NotificationEventConfig {
  label: string
  description: string
  category: 'security' | 'machines' | 'updates' | 'administration'
  defaultMode: NotificationMode
  allowedModes: NotificationMode[]
}

export const NOTIFICATION_EVENTS: Record<NotificationEventKey, NotificationEventConfig> = {
  criticalCve:           { label: 'Critical CVE Found',          description: 'A critical severity CVE was matched against installed packages',    category: 'security',       defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  highCve:               { label: 'High CVE Found',              description: 'A high severity CVE was matched against installed packages',        category: 'security',       defaultMode: 'digest',    allowedModes: ['immediate', 'digest', 'off'] },
  securityEvent:         { label: 'Security Event',              description: 'Failed authentication or suspicious activity detected',             category: 'security',       defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  integrityViolation:    { label: 'Integrity Violation',         description: 'File integrity or configuration drift detected on a machine',       category: 'security',       defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  eventsResolved:        { label: 'Security Events Resolved',    description: 'One or more security events were marked as resolved',               category: 'security',       defaultMode: 'digest',    allowedModes: ['digest', 'off'] },
  agentRegistered:       { label: 'New Agent Registered',        description: 'A new machine connected and registered for the first time',         category: 'machines',       defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  agentOffline:          { label: 'Agent Went Offline',          description: 'A monitored machine lost connection to the server',                 category: 'machines',       defaultMode: 'digest',    allowedModes: ['immediate', 'digest', 'off'] },
  machineDeleted:        { label: 'Machine Deleted',             description: 'A machine was permanently removed from ControlSphere',              category: 'machines',       defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  scanCompleted:         { label: 'Security Scan Completed',     description: 'A full security scan finished with a summary of findings',          category: 'machines',       defaultMode: 'digest',    allowedModes: ['digest', 'off'] },
  serverUpdateAvailable: { label: 'Server Update Available',     description: 'A new version of ControlSphere server is available on GitHub',     category: 'updates',        defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  machineUpdatesAvailable:{ label: 'Machine Updates Available',  description: 'One or more managed machines have pending OS/package updates',      category: 'updates',        defaultMode: 'digest',    allowedModes: ['digest', 'off'] },
  userCreated:           { label: 'New User Created',            description: 'A new user account was created in ControlSphere',                  category: 'administration', defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  userRoleChanged:       { label: 'User Role Changed',           description: 'A user\'s role or permissions were modified',                      category: 'administration', defaultMode: 'immediate', allowedModes: ['immediate', 'digest', 'off'] },
  loginBlocked:          { label: 'Login Attempt Blocked',       description: 'A login was blocked due to deactivated account or rate limiting',  category: 'administration', defaultMode: 'digest',    allowedModes: ['immediate', 'digest', 'off'] },
  bulkJobCompleted:      { label: 'Bulk Job Completed',          description: 'A bulk management job finished execution across target machines',   category: 'administration', defaultMode: 'digest',    allowedModes: ['digest', 'off'] },
}

// ─── Public template functions ────────────────────────────────────────────────

export interface DigestItem {
  event: NotificationEventKey
  title: string
  description: string
  machineName?: string
  machineId?: string
  severity?: string
  timestamp: Date
  extra?: Record<string, string>
  /** Number of identical events condensed into this entry; timestamp is the latest */
  count?: number
  /** Entries of one event with the same tag may share a line of the report */
  tag?: string
  /** Second line in the report */
  summary?: string
  /** Failed logins behind a security event */
  attempts?: number
}

export function renderTestEmail(serverUrl?: string | null, lang?: string): RenderedMail {
  return renderMail(buildTest(lang, new Date()), serverUrl)
}

export function renderImmediateEmail(opts: ImmediateInput & { serverUrl?: string | null }): RenderedMail {
  return renderMail(buildImmediate(opts), opts.serverUrl)
}

export function renderDigestEmail(opts: ReportInput & { serverUrl?: string | null }): RenderedMail {
  return renderMail(buildReport(opts), opts.serverUrl)
}
