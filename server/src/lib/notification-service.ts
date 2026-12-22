/**
 * NotificationService – listens to system events and dispatches emails.
 *
 * Errors and rare operational events are logged with [notifications] prefix.
 */

import { realtimeEvents } from './realtime-events'
import { prisma } from './prisma'
import { sendEmail, type SmtpConfig } from './email'
import {
  renderImmediateEmail,
  renderDigestEmail,
  NOTIFICATION_EVENTS,
  type NotificationEventKey,
  type NotificationMode,
  type DigestItem,
} from './email-templates'
import { DigestBuffer } from './digest-buffer'
import { getNotificationTexts, type NotificationTexts } from './notification-texts'
import type { ImmediateDetail } from './email/immediate'
import { loadEvent, loadJob, loadMachineIp, loadOffline, loadVulnerabilityDetails } from './email/immediate-data'
import { loadReportData } from './email/report-data'

interface NotificationConfig {
  enabled: boolean
  smtpHost: string | null
  smtpPort: number
  smtpUsername: string | null
  smtpPassword: string | null
  smtpFromEmail: string | null
  smtpFromName: string
  smtpTls: boolean
  smtpVerifyCert: boolean
  recipientEmails: string
  eventSettings: string
  digestEnabled: boolean
  digestHour: number
  digestMinute: number
  digestDays: string
}

// ─── Rate limiting ────────────────────────────────────────────────────────────

const rateLimitCounters: Map<string, { count: number; resetAt: number; warned?: boolean }> = new Map()
const MAX_IMMEDIATE_PER_HOUR = 10

function isRateLimited(eventKey: string): boolean {
  const now = Date.now()
  const entry = rateLimitCounters.get(eventKey)
  if (!entry || entry.resetAt < now) {
    rateLimitCounters.set(eventKey, { count: 1, resetAt: now + 3_600_000 })
    return false
  }
  if (entry.count >= MAX_IMMEDIATE_PER_HOUR) {
    return true
  }
  entry.count++
  return false
}

/** Without a digest, surplus mails are lost; say so once per event type and hour. */
function warnDiscarded(eventKey: string): void {
  const entry = rateLimitCounters.get(eventKey)
  if (!entry || entry.warned) return
  entry.warned = true
  console.warn(`[notifications] rate limit reached, discarding further "${eventKey}" mails (digest is disabled)`)
}

// Last reported number of pending updates per machine
const reportedUpdates: Map<string, number> = new Map()

// ─── Shared state on globalThis (survives hot-reload + shared across webpack/server modules) ──

const g = globalThis as typeof globalThis & {
  // An array is what earlier versions of this module left behind
  __notifDigestBuffer?: DigestBuffer | DigestItem[]
  __notifDigestTimer?: ReturnType<typeof setTimeout> | null
  __notifHandlers?: Record<string, (...args: unknown[]) => void>
}

function getDigestBuffer(): DigestBuffer {
  const current = g.__notifDigestBuffer
  if (current && !Array.isArray(current)) return current
  const buffer = new DigestBuffer()
  for (const item of current ?? []) buffer.add(item)
  g.__notifDigestBuffer = buffer
  return buffer
}
function getDigestTimer(): ReturnType<typeof setTimeout> | null { return g.__notifDigestTimer ?? null }
function setDigestTimer(t: ReturnType<typeof setTimeout> | null): void { g.__notifDigestTimer = t }

// ─── Config helpers ───────────────────────────────────────────────────────────

async function getConfig(): Promise<NotificationConfig | null> {
  try {
    const cfg = await prisma.notificationConfig.findUnique({ where: { id: 'global' } })
    if (!cfg || !cfg.enabled || !cfg.smtpHost || !cfg.smtpFromEmail || !cfg.recipientEmails) {
      return null
    }
    return cfg
  } catch (err) {
    console.error('[notifications] getConfig DB error:', err)
    return null
  }
}

function parseEventSettings(raw: string): Record<string, NotificationMode> {
  try {
    return JSON.parse(raw) as Record<string, NotificationMode>
  } catch {
    return {}
  }
}

function getMode(settings: Record<string, NotificationMode>, key: NotificationEventKey): NotificationMode {
  return settings[key] ?? NOTIFICATION_EVENTS[key]?.defaultMode ?? 'off'
}

function buildSmtpConfig(cfg: NotificationConfig): SmtpConfig {
  return {
    smtpHost:       cfg.smtpHost!,
    smtpPort:       cfg.smtpPort,
    smtpUsername:   cfg.smtpUsername,
    smtpPassword:   cfg.smtpPassword,
    smtpFromEmail:  cfg.smtpFromEmail!,
    smtpFromName:   cfg.smtpFromName,
    smtpTls:        cfg.smtpTls,
    smtpVerifyCert: cfg.smtpVerifyCert,
  }
}

function parseRecipients(raw: string): string[] {
  return raw.split(',').map(s => s.trim()).filter(Boolean)
}

// ─── Dispatch helper ──────────────────────────────────────────────────────────

interface NotificationContent {
  title: string
  description: string
  machineName?: string
  machineId?: string
  severity?: string
  extra?: Record<string, string>
  tag?: string
  summary?: string
  attempts?: number
}

interface NotifyOptions {
  /** Loaded only if the mail goes out immediately */
  details?: () => Promise<ImmediateDetail>
  /** Sent immediately although the event is collected, unless it is switched off */
  urgent?: boolean
}

async function dispatchImmediate(
  cfg: NotificationConfig,
  eventKey: NotificationEventKey,
  content: NotificationContent,
  serverUrl: string | null,
  lang: string,
  details: NotifyOptions['details']
): Promise<void> {
  if (isRateLimited(eventKey)) {
    if (cfg.digestEnabled) getDigestBuffer().add({ event: eventKey, ...content, timestamp: new Date() })
    else warnDiscarded(eventKey)
    return
  }

  const recipients = parseRecipients(cfg.recipientEmails)
  if (recipients.length === 0) return

  let detail: ImmediateDetail | undefined
  try {
    detail = await details?.()
  } catch (err) {
    console.error(`[notifications] details for "${eventKey}" could not be loaded:`, err)
  }

  const input = { ...content, event: eventKey, timestamp: new Date(), serverUrl, lang }
  let mail: ReturnType<typeof renderImmediateEmail>
  try {
    mail = renderImmediateEmail({ ...input, detail })
  } catch (err) {
    // Unexpected details must not cost the mail: the short note needs none
    console.error(`[notifications] mail for "${eventKey}" could not be built with its details:`, err)
    mail = renderImmediateEmail(input)
  }
  const { subject, html, text } = mail

  const smtp = buildSmtpConfig(cfg)
  await sendEmail(smtp, {
    to: recipients,
    subject,
    html,
    text,
    eventKey,
    machineId: content.machineId,
  })

  console.log(`[notifications] email sent (event: ${eventKey})`)
}

async function maybeNotify(
  eventKey: NotificationEventKey,
  build: (texts: NotificationTexts) => NotificationContent,
  { details, urgent }: NotifyOptions = {}
): Promise<void> {
  try {
    const cfg = await getConfig()
    if (!cfg) return

    const settings = parseEventSettings(cfg.eventSettings)
    const mode = getMode(settings, eventKey)

    if (mode === 'off') return
    const immediately = urgent || mode === 'immediate'
    if (!immediately && !cfg.digestEnabled) return

    const [serverUrl, lang] = await Promise.all([getServerUrl(), getAdminLanguage()])
    const content = build(getNotificationTexts(lang))

    if (immediately) {
      await dispatchImmediate(cfg, eventKey, content, serverUrl, lang, details)
    } else if (mode === 'digest') {
      getDigestBuffer().add({ event: eventKey, ...content, timestamp: new Date() })
    }
  } catch (err) {
    console.error(`[notifications] error in maybeNotify for "${eventKey}":`, err)
  }
}

async function getServerUrl(): Promise<string | null> {
  try {
    const sc = await prisma.serverConfig.findUnique({ where: { id: 'global' } })
    return sc?.serverUrl ?? null
  } catch {
    return null
  }
}

async function getAdminLanguage(): Promise<string> {
  try {
    const admin = await prisma.user.findFirst({
      where: { role: 'admin', active: true },
      select: { language: true },
      orderBy: { createdAt: 'asc' },
    })
    return admin?.language ?? 'en'
  } catch {
    return 'en'
  }
}

async function getMachineName(machineId: string): Promise<string> {
  try {
    const m = await prisma.machine.findUnique({ where: { id: machineId }, select: { hostname: true } })
    return m?.hostname || machineId
  } catch {
    return machineId
  }
}

// ─── Event listeners ──────────────────────────────────────────────────────────

async function onSecurityEvent(data: unknown): Promise<void> {
  const { machineId, event } = data as {
    machineId: string
    event: { id?: string; type: string; severity?: string; message?: string; details?: unknown }
  }

  let eventKey: NotificationEventKey = 'securityEvent'
  if (event.type === 'integrity') eventKey = 'integrityViolation'

  // Events relayed from the agent connection carry details instead of a message
  const message = event.message ?? (typeof event.details === 'string' ? event.details : event.type)
  const attempts = event.type === 'failed_auth' ? Number(/^(\d+) failed login/.exec(message)?.[1]) || undefined : undefined
  const tag = eventKey === 'integrityViolation' ? undefined : event.type === 'failed_auth' ? event.type : message

  const machineName = await getMachineName(machineId)
  await maybeNotify(eventKey, t => ({
    title: t.securityEvent.title(message),
    description: t.securityEvent.description(machineName),
    machineName,
    machineId,
    severity: event.severity,
    extra: { [t.labels.type]: event.type },
    tag,
    attempts,
  }), { details: () => loadEvent(event.id, event.type, message) })
}

async function onScanCompleted(data: unknown): Promise<void> {
  const { machineId, summary } = data as {
    machineId: string
    summary: {
      totalPackages?: number
      total?: number
      updates?: number
      securityUpdates?: number
    }
  }
  if (!summary) return
  const updates = summary.updates ?? 0
  const securityUpdates = summary.securityUpdates ?? 0

  const machineName = await getMachineName(machineId)

  const totalPackages = summary.totalPackages ?? summary.total ?? 0
  await maybeNotify('scanCompleted', t => ({
    title: t.scanCompleted.title(machineName),
    description: t.scanCompleted.description(totalPackages),
    machineName, machineId,
    extra: { [t.labels.packages]: String(totalPackages) },
  }))

  // Scans repeat every 30 minutes, so only a changed number is news
  const pendingUpdates = updates + securityUpdates
  if (pendingUpdates === 0) {
    reportedUpdates.delete(machineId)
  } else if (reportedUpdates.get(machineId) !== pendingUpdates) {
    reportedUpdates.set(machineId, pendingUpdates)
    await maybeNotify('machineUpdatesAvailable', t => ({
      title: t.machineUpdates.title(pendingUpdates, machineName),
      description: t.machineUpdates.description(machineName),
      machineName, machineId,
      extra: {
        [t.labels.packageUpdates]: String(updates),
        [t.labels.securityPatches]: String(securityUpdates),
      },
    }))
  }
}

const MAX_LISTED_VULNERABILITIES = 10

async function onVulnerabilitiesFound(data: unknown): Promise<void> {
  const { machineId, critical, high, items } = data as {
    machineId: string
    critical: number
    high: number
    items: Array<{ cveId: string; severity: string; packageName: string; fixedVersion: string | null }>
  }
  if (critical <= 0 && high <= 0) return

  const machineName = await getMachineName(machineId)
  const listed = [...items]
    .sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical'))
    .slice(0, MAX_LISTED_VULNERABILITIES)

  await maybeNotify(critical > 0 ? 'criticalCve' : 'highCve', t => {
    const texts = t.vulnerabilities
    return {
      title: critical > 0 ? texts.criticalTitle(critical, machineName) : texts.highTitle(high, machineName),
      description: texts.description(machineName, critical, high),
      machineName, machineId,
      severity: critical > 0 ? 'critical' : 'high',
    }
  }, {
    details: async () => ({
      kind: 'vulnerabilities',
      critical,
      high,
      items: await loadVulnerabilityDetails(machineId, listed),
    }),
  })
}

async function onJobFinished(data: unknown): Promise<void> {
  const job = data as {
    jobId: string
    name: string
    status: 'SUCCESS' | 'FAILED' | 'ABORTED'
    total: number
    succeeded: number
    failed: number
  }
  await maybeNotify('bulkJobCompleted', t => {
    const texts = { SUCCESS: t.jobSucceeded, FAILED: t.jobFailed, ABORTED: t.jobAborted }[job.status]
    return {
      title: texts.title(job.name),
      description: texts.description(job),
      summary: texts.description(job),
      extra: {
        [t.labels.succeeded]: String(job.succeeded),
        [t.labels.failed]: String(job.failed),
        [t.labels.total]: String(job.total),
      },
    }
  }, { urgent: job.status !== 'SUCCESS', details: () => loadJob(job) })
}

async function onUpdateAvailable(data: unknown): Promise<void> {
  const { aheadBy } = data as { latestSha: string; aheadBy: number }
  await maybeNotify('serverUpdateAvailable', t => ({
    title: t.serverUpdate.title,
    description: t.serverUpdate.description(aheadBy),
    extra: { [t.labels.commitsAhead]: String(aheadBy) },
  }), { details: async () => ({ kind: 'server', aheadBy }) })
}

async function onAuditLog(data: unknown): Promise<void> {
  const d = data as { machineId?: string; log?: { action?: string; severity?: string; details?: string | null } }
  if (!d?.log?.action) {
    console.error(`[notifications] onAuditLog: received invalid data — no log.action`, JSON.stringify(data).slice(0, 300))
    return
  }
  const log = d.log as { action: string; severity: string; details: string | null }

  let parsed: Record<string, string> = {}
  try { parsed = JSON.parse(log.details || '{}') } catch {}

  switch (log.action) {
    case 'USER_CREATED': {
      // Audit details use targetUsername (see admin/users/route.ts)
      const username = parsed.targetUsername || parsed.username
      const role = parsed.targetRole || parsed.role || ''
      await maybeNotify('userCreated', t => ({
        title: t.userCreated.title(username || t.unknownUser),
        description: t.userCreated.description,
        extra: { [t.labels.username]: username || t.unknownUser, [t.labels.role]: role },
      }), username ? {
        details: async () => ({ kind: 'user', action: 'created', username, role, by: parsed.createdBy }),
      } : {})
      break
    }
    case 'USER_ROLE_CHANGED': {
      // Audit details use targetUsername, newRole (see admin/users/[id]/route.ts)
      const username = parsed.targetUsername || parsed.username
      const newRole  = parsed.newRole || parsed.role || ''
      const oldRole  = parsed.previousRole || ''
      await maybeNotify('userRoleChanged', t => ({
        title: t.userRoleChanged.title(username || t.unknownUser),
        description: t.userRoleChanged.description,
        extra: {
          [t.labels.username]: username || t.unknownUser,
          [t.labels.newRole]: newRole,
          ...(oldRole ? { [t.labels.previousRole]: oldRole } : {}),
        },
      }), username ? {
        details: async () => ({
          kind: 'user', action: 'role', username, role: newRole, previousRole: oldRole, by: parsed.changedBy,
        }),
      } : {})
      break
    }
    case 'USER_DEACTIVATED': {
      const username = parsed.targetUsername || parsed.username
      await maybeNotify('loginBlocked', t => ({
        title: t.userDeactivated.title(username || t.unknownUser),
        description: t.userDeactivated.description,
        extra: { [t.labels.username]: username || t.unknownUser },
      }), username ? {
        details: async () => ({ kind: 'user', action: 'deactivated', username, by: parsed.changedBy }),
      } : {})
      break
    }
    case 'USER_LOGIN_BLOCKED': {
      const username = parsed.username || parsed.targetUsername
      await maybeNotify('loginBlocked', t => ({
        title: t.loginBlocked.title,
        description: t.loginBlocked.description(username || t.unknownUser),
        extra: { [t.labels.username]: username || t.unknownUser },
      }), username ? {
        details: async () => ({ kind: 'user', action: 'blocked', username, ip: parsed.ip }),
      } : {})
      break
    }
    case 'MACHINE_DELETED': {
      const hostname = parsed.hostname || parsed.machineId || 'unknown'
      const machineId = parsed.machineId || ''
      await maybeNotify('machineDeleted', t => ({
        title: t.machineDeleted.title(hostname),
        description: t.machineDeleted.description,
        machineName: hostname,
        machineId,
        extra: hostname !== machineId ? { [t.labels.hostname]: hostname } : {},
      }), { details: async () => ({ kind: 'machine', action: 'deleted', ip: parsed.ip }) })
      break
    }
    default:
      // Not a monitored action
      break
  }
}

async function onAgentRegistered(data: unknown): Promise<void> {
  const { machineId, hostname } = data as { machineId: string; hostname: string }
  await maybeNotify('agentRegistered', t => ({
    title: t.agentRegistered.title(hostname),
    description: t.agentRegistered.description,
    machineName: hostname,
    machineId,
  }), { details: async () => ({ kind: 'machine', action: 'registered', ip: await loadMachineIp(machineId) }) })
}

async function onMachineOffline(data: unknown): Promise<void> {
  const { machineId, hostname } = data as { machineId: string; hostname: string }
  await maybeNotify('agentOffline', t => ({
    title: t.agentOffline.title(hostname),
    description: t.agentOffline.description(hostname),
    machineName: hostname,
    machineId,
  }), { details: () => loadOffline(machineId) })
}

async function onSecurityEventsResolved(data: unknown): Promise<void> {
  const { machineId, resolvedCount } = data as { machineId: string; resolvedCount: number }
  const machineName = await getMachineName(machineId)
  await maybeNotify('eventsResolved', t => ({
    title: t.eventsResolved.title(resolvedCount),
    description: t.eventsResolved.description(machineName),
    machineName, machineId,
    extra: { [t.labels.resolved]: String(resolvedCount) },
  }))
}

// ─── Digest scheduler ─────────────────────────────────────────────────────────

function msUntilNextDigest(hour: number, minute: number, days: number[]): number {
  const now = new Date()
  let candidate = new Date(now)
  candidate.setHours(hour, minute, 0, 0)

  for (let i = 0; i < 8; i++) {
    if (candidate > now && days.includes(candidate.getDay())) {
      return candidate.getTime() - now.getTime()
    }
    candidate = new Date(candidate.getTime() + 86_400_000)
    candidate.setHours(hour, minute, 0, 0)
  }
  return 86_400_000
}

function parseDays(raw: string): number[] {
  return raw.split(',').map(Number).filter(n => !isNaN(n))
}

async function sendDigest(): Promise<void> {
  const buffer = getDigestBuffer()
  if (buffer.size === 0) {
    scheduleNextDigest()
    return
  }

  try {
    const cfg = await getConfig()
    if (!cfg || !cfg.digestEnabled) return

    const recipients = parseRecipients(cfg.recipientEmails)
    if (recipients.length === 0) return

    const [serverUrl, lang] = await Promise.all([getServerUrl(), getAdminLanguage()])
    const snapshot = buffer.snapshot()
    const { items, dropped } = snapshot
    const now = new Date()
    const { situation, pulse } = await loadReportData(now)
    const schedule = {
      hour: cfg.digestHour,
      minute: cfg.digestMinute ?? 0,
      days: parseDays(cfg.digestDays),
    }
    const { subject, html, text } = renderDigestEmail({
      items, dropped, date: now, serverUrl, lang, situation, pulse, schedule,
    })
    const smtp = buildSmtpConfig(cfg)

    await sendEmail(smtp, { to: recipients, subject, html, text, eventKey: 'digest' })
    buffer.remove(snapshot)
    console.log(`[notifications] digest sent (${items.length} entries${dropped ? `, ${dropped} older dropped` : ''})`)
  } catch (err) {
    console.error('[notifications] Error sending digest (events preserved for retry):', err)
  } finally {
    scheduleNextDigest()
  }
}

function scheduleNextDigest(): void {
  prisma.notificationConfig.findUnique({ where: { id: 'global' } }).then(cfg => {
    // Cleared only now: overlapping calls must not leave a second timer behind
    const prev = getDigestTimer()
    if (prev) clearTimeout(prev)
    if (!cfg || !cfg.digestEnabled) {
      getDigestBuffer().clear()
      setDigestTimer(null)
      return
    }
    const days = parseDays(cfg.digestDays)
    const ms = msUntilNextDigest(cfg.digestHour, cfg.digestMinute ?? 0, days)
    setDigestTimer(setTimeout(() => { sendDigest() }, ms))
  }).catch(err => console.error('[notifications] scheduleNextDigest error:', err))
}

// ─── Hot-reload safe handler management ──────────────────────────────────────

function buildHandlers(): Record<string, (...args: unknown[]) => void> {
  return {
    security_event:          (d: unknown) => { onSecurityEvent(d).catch(e => console.error('[notifications] security_event handler error:', e)) },
    scan_completed:          (d: unknown) => { onScanCompleted(d).catch(e => console.error('[notifications] scan_completed handler error:', e)) },
    update_available:        (d: unknown) => { onUpdateAvailable(d).catch(e => console.error('[notifications] update_available handler error:', e)) },
    audit_log:               (d: unknown) => { onAuditLog(d).catch(e => console.error('[notifications] audit_log handler error:', e)) },
    security_events_resolved:(d: unknown) => { onSecurityEventsResolved(d).catch(e => console.error('[notifications] security_events_resolved handler error:', e)) },
    agent_registered:        (d: unknown) => { onAgentRegistered(d).catch(e => console.error('[notifications] agent_registered handler error:', e)) },
    machine_offline:         (d: unknown) => { onMachineOffline(d).catch(e => console.error('[notifications] machine_offline handler error:', e)) },
    job_finished:            (d: unknown) => { onJobFinished(d).catch(e => console.error('[notifications] job_finished handler error:', e)) },
    vulnerabilities_found:   (d: unknown) => { onVulnerabilitiesFound(d).catch(e => console.error('[notifications] vulnerabilities_found handler error:', e)) },
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export const notificationService = {
  initialize(): void {
    // Remove old handlers from previous module load (hot-reload)
    if (g.__notifHandlers) {
      for (const [event, handler] of Object.entries(g.__notifHandlers)) {
        realtimeEvents.removeListener(event, handler)
      }
    }

    // Register fresh handlers that reference this module's code
    const handlers = buildHandlers()
    for (const [event, handler] of Object.entries(handlers)) {
      realtimeEvents.on(event, handler)
    }
    g.__notifHandlers = handlers

    scheduleNextDigest()
    console.log('[notifications] NotificationService initialized — listening for events')
  },

  shutdown(): void {
    const timer = getDigestTimer()
    if (timer) { clearTimeout(timer); setDigestTimer(null) }
    if (g.__notifHandlers) {
      for (const [event, handler] of Object.entries(g.__notifHandlers)) {
        realtimeEvents.removeListener(event, handler)
      }
      g.__notifHandlers = undefined
    }
    console.log('[notifications] NotificationService shutdown')
  },

  /** Re-schedule digest timer (call after notification config changes) */
  rescheduleDigest(): void {
    scheduleNextDigest()
  },

  /** Diagnostic info for debugging — exposed via /api/notification-config GET */
  getDiagnostics(): {
    digestBufferSize: number
    digestBufferEvents: string[]
    digestTimerActive: boolean
    handlersRegistered: boolean
    listenerCounts: Record<string, number>
  } {
    const { items } = getDigestBuffer().snapshot()
    const counts: Record<string, number> = {}
    for (const event of Object.keys(buildHandlers())) {
      counts[event] = (realtimeEvents as any).listenerCount?.(event) ?? -1
    }
    return {
      digestBufferSize: items.length,
      digestBufferEvents: items.map(i => `${i.event}: ${i.title}`),
      digestTimerActive: getDigestTimer() !== null,
      handlersRegistered: !!g.__notifHandlers,
      listenerCounts: counts,
    }
  },
}
