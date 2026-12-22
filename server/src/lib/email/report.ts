/** The report (digest): the situation now, what to do, and what has happened. */

import type { DigestItem, NotificationEventKey } from '../email-templates'
import { clip, toBars, WARM_AT, type Block, type ListRow, type Mail, type Todo } from './model'
import { getEmailStrings, mailLang, nameList, numberWord, type EmailStrings } from './strings'

export interface ReportMachine {
  id: string
  hostname: string
  online: boolean
  agentVersion: string | null
  securityUpdates: number
  restartPending: boolean
}

export interface ReportFinding {
  type: string
  severity: string
  message: string
  machineIds: string[]
}

export interface ReportSituation {
  machines: ReportMachine[]
  /** Critical vulnerabilities an update closes, each CVE once over all machines */
  critical: number
  findings: ReportFinding[]
  latestAgent: string | null
}

export interface ReportPulse {
  /** One value per half hour of the last 24 hours, oldest first */
  buckets: Array<{ average: number | null; peak: number | null }>
  busiest: { hostname: string; percent: number; time: Date } | null
}

export interface ReportSchedule {
  hour: number
  minute: number
  /** 0 = Sunday */
  days: number[]
}

export interface ReportInput {
  items: DigestItem[]
  /** Entries the buffer had to discard */
  dropped?: number
  date: Date
  lang?: string
  situation?: ReportSituation | null
  pulse?: ReportPulse | null
  schedule?: ReportSchedule | null
}

const MAX_LINES = 12
const MAX_TODOS = 3
const RANK = ['info', 'low', 'medium', 'high', 'critical']
const rank = (severity: string) => RANK.indexOf(severity)

const CATEGORY: Record<NotificationEventKey, number> = {
  criticalCve: 0, highCve: 0, securityEvent: 0, integrityViolation: 0, eventsResolved: 0,
  agentRegistered: 1, agentOffline: 1, machineDeleted: 1, scanCompleted: 1,
  serverUpdateAvailable: 2, machineUpdatesAvailable: 2,
  userCreated: 3, userRoleChanged: 3, loginBlocked: 3, bulkJobCompleted: 3,
}

function assess(situation: ReportSituation) {
  const { machines, findings, latestAgent } = situation
  const known = new Set(machines.map((m) => m.id))
  const open = findings
    .map((f) => ({ ...f, machineIds: f.machineIds.filter((id) => known.has(id)) }))
    .filter((f) => rank(f.severity) >= rank('medium') && f.machineIds.length > 0)
    .sort((a, b) => b.machineIds.length - a.machineIds.length || rank(b.severity) - rank(a.severity))

  const updates = machines.filter((m) => m.securityUpdates > 0)
  const restart = machines.filter((m) => m.restartPending)
  const severe = new Set(open.filter((f) => rank(f.severity) >= rank('high')).flatMap((f) => f.machineIds))
  const offline = machines.filter((m) => !m.online)
  const quiet = machines.filter((m) => m.online && !m.securityUpdates && !m.restartPending && !severe.has(m.id))
  // The same rule as the overview
  const reinstall = machines.filter(
    (m) => !m.agentVersion || (!m.online && latestAgent !== null && m.agentVersion !== latestAgent),
  )
  return { open, updates, restart, severe, offline, quiet, reinstall }
}

function headline(t: EmailStrings, situation: ReportSituation): { subject: string; heading: [string, string?] } {
  const { updates, restart, severe, offline, quiet } = assess(situation)
  const r = t.report

  const first = updates.length
    ? { count: updates.length, head: r.updatesHead, subject: r.updatesSubject }
    : restart.length
      ? { count: restart.length, head: r.restartHead, subject: r.restartSubject }
      : severe.size
        ? { count: severe.size, head: r.findingsHead, subject: r.findingsSubject }
        : null

  if (!first) {
    if (!offline.length) return { subject: r.calm.replace(/\.$/, ''), heading: [r.calm] }
    return {
      subject: r.offlineSubject(offline.length),
      heading: [
        r.offlineHead(numberWord(t, offline.length, true), offline.length),
        quiet.length ? r.quiet(numberWord(t, quiet.length, true), quiet.length) : undefined,
      ],
    }
  }

  const q = quiet.length
  const o = offline.length
  const second = q && o
    ? r.quietAndOffline(numberWord(t, q, true), q, numberWord(t, o), o)
    : q ? r.quiet(numberWord(t, q, true), q)
      : o ? r.offline(numberWord(t, o, true), o)
        : undefined
  return {
    subject: o ? `${first.subject(first.count)}, ${r.andOffline(o)}` : first.subject(first.count),
    heading: [first.head(numberWord(t, first.count, true), first.count), second],
  }
}

function todos(t: EmailStrings, situation: ReportSituation): Todo[] {
  const { open, updates, restart, offline, reinstall } = assess(situation)
  const names = (list: ReportMachine[]) => nameList(t, list.map((m) => m.hostname))
  const r = t.report
  const result: Todo[] = []

  if (updates.length) {
    result.push({
      tone: 'crit',
      title: r.update(updates.length),
      detail: r.closesFor(names(updates), situation.critical),
      path: '/security',
    })
  } else if (restart.length) {
    result.push({ tone: 'warn', title: r.restart, detail: r.restartDetail(names(restart)), path: '/security' })
  }

  const finding = open[0]
  if (finding) {
    const ssh = finding.type !== 'drift' ? null
      : finding.message.includes('PasswordAuthentication') ? r.ssh.password
        : finding.message.includes('PermitRootLogin') ? r.ssh.root
          : null
    result.push({
      tone: 'warn',
      title: ssh ?? clip(finding.message, 120),
      detail: r.findingDetail(finding.machineIds.length, t.severities[finding.severity] ?? finding.severity),
      path: '/security',
    })
  }

  if (reinstall.length) {
    const list = names(reinstall)
    const allOffline = reinstall.every((m) => offline.includes(m))
    result.push({
      tone: 'mut',
      title: r.reinstall,
      detail: allOffline ? r.allOffline(list, reinstall.length) : list,
      path: '/',
    })
  }
  return result.slice(0, MAX_TODOS)
}

function pulseBlock(t: EmailStrings, pulse: ReportPulse): Block | null {
  if (!pulse.buckets.some((b) => b.average !== null)) return null
  const { busiest } = pulse
  const time = busiest?.time.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' })
  const caption = busiest && time
    ? `${t.report.pulse} ${t.report.busiest(clip(busiest.hostname, 60), Math.round(busiest.percent), time)}`
    : t.report.pulse
  return {
    type: 'pulse',
    bars: toBars(pulse.buckets.map((b) => ({ value: b.average, hot: (b.peak ?? 0) >= WARM_AT }))),
    caption,
    label: t.report.pulseLabel,
  }
}

/** One line per kind of entry; machines of equal entries are listed together. */
function lines(t: EmailStrings, items: DigestItem[]): ListRow[] {
  const groups = new Map<string, DigestItem[]>()
  for (const item of items) {
    const key = JSON.stringify([item.event, item.machineName ? item.tag ?? '' : item.title])
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }

  const latest = (group: DigestItem[]) => Math.max(...group.map((i) => i.timestamp.getTime()))
  return Array.from(groups.values())
    .sort((a, b) => CATEGORY[a[0].event] - CATEGORY[b[0].event] || latest(b) - latest(a))
    .map((group) => {
      const [first] = group
      const total = group.reduce((sum, i) => sum + (i.count ?? 1), 0)
      const hosts = Array.from(new Set(group.flatMap((i) => (i.machineName ? [i.machineName] : []))))
      const meta = new Date(latest(group)).toLocaleString(t.locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' })

      if (group.length === 1 || !hosts.length) {
        const title = total > 1 ? `${clip(first.title, 160)} (${total}×)` : first.title
        const named = !first.machineName || first.title.includes(first.machineName)
        return { title, detail: first.summary ?? (named ? undefined : first.machineName), meta }
      }

      const where = nameList(t, hosts)
      const g = t.grouped
      const counts = group.flatMap((i) => (i.attempts ? [i.attempts] : []))
      const title = first.tag === 'failed_auth' ? g.failedLogins(where)
        : first.event === 'securityEvent' && first.tag ? g.message(clip(first.tag, 120), where)
          : g.events[first.event](where, total)
      return {
        title,
        detail: first.tag === 'failed_auth' && counts.length ? g.attempts(nameList(t, counts.map(String))) : undefined,
        meta,
      }
    })
}

function footer(t: EmailStrings, schedule: ReportSchedule | null | undefined): string {
  const days = schedule?.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) ?? []
  if (!schedule || !days.length) return t.report.noSchedule
  const time = `${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`
  // Monday first
  const names = Array.from(new Set(days)).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => t.weekdays[d])
  const list = names.length === 7 ? t.report.everyDay
    : names.length === 1 ? names[0]
      : `${names.slice(0, -1).join(', ')} ${t.and} ${names[names.length - 1]}`
  return t.report.schedule(time, list)
}

export function buildReport(input: ReportInput): Mail {
  const { items, date, situation, pulse, schedule, dropped = 0 } = input
  const lang = mailLang(input.lang)
  const t = getEmailStrings(lang)
  const total = items.reduce((sum, i) => sum + (i.count ?? 1), 0) + dropped
  const all = lines(t, items)
  const rest = all.length - Math.min(all.length, MAX_LINES) + dropped

  const head = situation?.machines.length
    ? headline(t, situation)
    : { subject: t.report.eventsSubject(total), heading: [t.report.plain] as [string, string?] }

  const blocks: Block[] = []
  const chart = pulse ? pulseBlock(t, pulse) : null
  if (chart) blocks.push(chart)
  const open = situation ? todos(t, situation) : []
  if (open.length) blocks.push({ type: 'todo', title: t.report.todo, items: open })
  blocks.push({ type: 'button', label: t.open, path: '/' })
  blocks.push({ type: 'list', title: t.report.since, rows: all.slice(0, MAX_LINES), more: rest ? t.more(rest) : undefined })

  const critical = situation?.critical ?? 0
  return {
    lang,
    subject: head.subject,
    preheader: critical > 0 ? t.report.closes(critical) : t.report.eventsSubject(total),
    when: date.toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' }),
    heading: head.heading,
    blocks,
    footer: footer(t, schedule),
  }
}
