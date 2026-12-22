/** Mails for single events. Details that could not be loaded are simply left out. */

import type { NotificationEventKey } from '../email-templates'
import { clip, type Bar, type Block, type Fact, type ListRow, type Mail, type Tone } from './model'
import { getEmailStrings, mailLang, nameList, numberWord, type EmailStrings } from './strings'

export interface VulnerabilityDetail {
  cveId: string
  severity: string
  packageName: string
  fixedVersion: string | null
  sourceName?: string
  installedVersion?: string
  description?: string | null
  score?: number | null
}

export interface JobRow {
  hostname: string
  machineId: string
  status: string
  error?: string | null
}

export type ImmediateDetail =
  | { kind: 'vulnerabilities'; critical: number; high: number; items: VulnerabilityDetail[] }
  | {
      kind: 'offline'
      others?: number
      lastSeen?: Date
      cpu?: number
      ram?: number
      uptimeSeconds?: number
      bars?: Bar[]
    }
  | {
      kind: 'event'
      type: string
      message: string
      path?: string
      sourceIp?: string
      sourceHost?: string
      attempts?: number
      lastAttempt?: Date
    }
  | { kind: 'job'; name: string; status: string; total: number; succeeded: number; failed: number; rows: JobRow[] }
  | {
      kind: 'user'
      action: 'created' | 'role' | 'deactivated' | 'blocked'
      username: string
      role?: string
      previousRole?: string
      by?: string
      ip?: string
    }
  | { kind: 'machine'; action: 'registered' | 'deleted'; ip?: string }
  | { kind: 'server'; aheadBy: number }

export interface ImmediateInput {
  event: NotificationEventKey
  title: string
  description: string
  machineName?: string
  machineId?: string
  severity?: string
  timestamp: Date
  extra?: Record<string, string>
  lang?: string
  detail?: ImmediateDetail
}

interface Variant {
  subject: string
  preheader: string
  heading: [string, string?]
  blocks: Block[]
  footer?: string
}

const MAX_ROWS = 10

const machinePath = (id: string | undefined, anchor = '') =>
  id ? `/machine/${encodeURIComponent(id)}${anchor}` : '/'

const toneOf = (severity: string): Tone =>
  severity === 'critical' ? 'crit' : severity === 'high' || severity === 'medium' ? 'warn' : 'mut'

const time = (t: EmailStrings, date: Date) => date.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' })

const dateTime = (t: EmailStrings, date: Date) =>
  t.time(date.toLocaleString(t.locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))

type Input<K extends ImmediateDetail['kind']> = ImmediateInput & { detail: Extract<ImmediateDetail, { kind: K }> }

function vulnerabilities(t: EmailStrings, input: Input<'vulnerabilities'>): Variant {
  const { detail, machineName = '', machineId } = input
  const m = t.immediate
  const critical = detail.critical > 0
  const count = critical ? detail.critical : detail.high
  const total = detail.critical + detail.high

  // One row per CVE; several affected packages share it
  const rows = new Map<string, VulnerabilityDetail[]>()
  for (const item of detail.items) {
    const group = rows.get(item.cveId)
    if (group) group.push(item)
    else rows.set(item.cveId, [item])
  }
  const shown = Array.from(rows.entries())
    .sort(([, a], [, b]) => Number(b[0].severity === 'critical') - Number(a[0].severity === 'critical'))
    .slice(0, MAX_ROWS)
  const listed = shown.flatMap(([, group]) => group)

  const source = (i: VulnerabilityDetail) => i.sourceName || i.packageName
  const sources = Array.from(new Set(listed.map(source)))
  const single = total <= shown.length && sources.length === 1 ? sources[0] : null

  const list: ListRow[] = shown.map(([cveId, group]) => {
    const [first] = group
    const score = first.score ? `${first.score.toLocaleString(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ` : ''
    const packages = group
      .map((i) => [i.packageName, i.fixedVersion && m.fixedInLine(i.fixedVersion)].filter(Boolean).join(' · '))
      .join('; ')
    return {
      title: cveId,
      monoTitle: true,
      detail: first.description ? clip(first.description, 120) : packages,
      meta: `${score}${t.severities[first.severity] ?? first.severity}`,
      metaTone: toneOf(first.severity),
    }
  })

  const versions = new Map<string, VulnerabilityDetail>()
  for (const item of listed) if (!versions.has(item.packageName)) versions.set(item.packageName, item)
  const [example] = listed
  const distinct = new Set(listed.map((i) => JSON.stringify([i.installedVersion, i.fixedVersion])))
  const facts: Fact[] = []
  if (distinct.size === 1) {
    if (example.installedVersion) facts.push({ label: m.installed, value: example.installedVersion, mono: true })
    if (example.fixedVersion) facts.push({ label: m.fixedIn, value: example.fixedVersion, mono: true })
  } else {
    for (const item of Array.from(versions.values()).slice(0, 5)) {
      const value = [item.installedVersion, item.fixedVersion].filter(Boolean).join(' → ')
      if (value) facts.push({ label: clip(item.packageName, 40), value, mono: true })
    }
  }

  const blocks: Block[] = [{
    type: 'list',
    title: m.affected,
    rows: list,
    more: total > shown.length ? m.shown(shown.length, total) : undefined,
  }]
  if (facts.length) blocks.push({ type: 'facts', facts })
  blocks.push({ type: 'button', label: m.viewUpdate(machineName), path: machinePath(machineId, '#luecken') })

  const fixable = single !== null && listed.every((i) => i.fixedVersion)
  const sub = fixable ? m.oneUpdate(single, shown.length) : undefined
  return {
    subject: (critical ? m.criticalSubject : m.highSubject)(machineName, count, single),
    preheader: sub ?? input.description,
    heading: [(critical ? m.critical : m.high)(numberWord(t, count, true), count, machineName), sub],
    blocks,
  }
}

function offline(t: EmailStrings, input: Input<'offline'>): Variant {
  const { detail, machineName = '', machineId } = input
  const m = t.immediate
  const since = detail.lastSeen ? time(t, detail.lastSeen) : null
  const others = detail.others === undefined ? undefined
    : detail.others === 0 ? m.othersRun : m.othersOffline(detail.others)

  const facts: Fact[] = []
  if (since) facts.push({ label: m.lastSeen, value: t.time(since) })
  if (detail.cpu !== undefined && detail.ram !== undefined) {
    facts.push({ label: m.lastValues, value: m.values(Math.round(detail.cpu), Math.round(detail.ram)) })
  }
  if (detail.uptimeSeconds !== undefined) facts.push({ label: m.wasUp, value: m.duration(detail.uptimeSeconds) })

  const blocks: Block[] = []
  if (detail.bars?.length) {
    blocks.push({
      type: 'pulse',
      bars: detail.bars,
      caption: m.offlinePulse(machineName, since),
      label: m.offlinePulseLabel(machineName),
    })
  }
  if (facts.length) blocks.push({ type: 'facts', facts })
  blocks.push({ type: 'para', text: m.offlineHint(machineName) })
  blocks.push({ type: 'button', label: t.openMachine(machineName), path: machinePath(machineId) })

  return {
    subject: m.offlineSubject(machineName),
    preheader: [since && m.lastSeenAt(since), others].filter(Boolean).join(' ') || input.description,
    heading: [m.offline(machineName), others],
    blocks,
  }
}

function securityEvent(t: EmailStrings, input: Input<'event'>): Variant {
  const { detail, machineName = '', machineId, severity } = input
  const m = t.immediate
  const facts: Fact[] = []
  const severityFact: Fact[] = severity
    ? [{ label: m.severity, value: t.severities[severity] ?? severity, tone: toneOf(severity) }]
    : []
  const button: Block = { type: 'button', label: m.viewEvent, path: machinePath(machineId, '#ereignisse') }

  if (detail.type === 'failed_auth' && detail.attempts && detail.sourceIp) {
    facts.push({
      label: m.from,
      value: detail.sourceIp,
      mono: true,
      note: detail.sourceHost ? m.thisIs(detail.sourceHost) : undefined,
    })
    facts.push({ label: m.attempts, value: String(detail.attempts) })
    if (detail.lastAttempt) facts.push({ label: m.lastAttempt, value: dateTime(t, detail.lastAttempt) })
    return {
      subject: m.loginsSubject(machineName, detail.attempts),
      preheader: detail.message,
      heading: [m.loginsHead(numberWord(t, detail.attempts, true), detail.attempts, machineName), m.sameAddress],
      blocks: [
        { type: 'facts', facts: [...facts, ...severityFact] },
        { type: 'para', lead: m.wasThisYou, text: m.markResolved(detail.sourceHost ?? detail.sourceIp) },
        button,
      ],
    }
  }

  if (input.event === 'integrityViolation') {
    if (detail.path) facts.push({ label: m.file, value: detail.path, mono: true })
    facts.push({ label: m.finding, value: detail.message })
    return {
      subject: detail.path ? m.fileSubject(machineName) : `${machineName}: ${t.events.integrityViolation}`,
      preheader: detail.message,
      heading: [(detail.path ? m.fileHead : m.integrityHead)(machineName), detail.path],
      blocks: [{ type: 'facts', facts: [...facts, ...severityFact] }, button],
    }
  }

  const blocks: Block[] = []
  if (severityFact.length) blocks.push({ type: 'facts', facts: severityFact })
  blocks.push(button)
  return {
    subject: `${machineName}: ${clip(detail.message, 100)}`,
    preheader: detail.message,
    heading: [m.eventHead(machineName), detail.message],
    blocks,
  }
}

function job(t: EmailStrings, input: Input<'job'>): Variant {
  const { detail } = input
  const m = t.immediate
  const failed = detail.rows.filter((r) => r.status === 'FAILED')
  const skipped = detail.rows.filter((r) => r.status === 'SKIPPED' || r.status === 'ABORTED')
  const name = clip(detail.name, 60)
  const where = failed.length === 1 && detail.failed === 1 ? clip(failed[0].hostname, 60) : m.machines(detail.failed)
  const counts = m.jobCounts(detail.succeeded, detail.total)
  const untouched = detail.rows.filter((r) => r.status === 'SKIPPED').map((r) => r.hostname)

  const order: Record<string, number> = { FAILED: 0, SUCCESS: 2 }
  const rows: ListRow[] = [...detail.rows]
    .sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1))
    .slice(0, MAX_ROWS)
    .map((row) => ({
      title: row.hostname,
      detail: row.error ? clip(row.error, 160) : undefined,
      monoDetail: true,
      meta: m.states[row.status as keyof typeof m.states] ?? row.status,
      metaTone: row.status === 'SUCCESS' ? 'ok' : row.status === 'FAILED' ? 'crit' : 'mut',
    }))

  const head = detail.status === 'ABORTED' ? m.jobAborted(name)
    : detail.status === 'FAILED' ? m.jobFailed(name, where)
      : m.jobSucceeded(name)
  const sub = detail.status === 'SUCCESS' || !untouched.length
    ? counts
    : m.untouched(nameList(t, untouched), untouched.length)

  const target = failed[0] ?? skipped[0]
  const blocks: Block[] = []
  if (rows.length) {
    const rest = detail.total - rows.length
    blocks.push({ type: 'list', title: m.sequence, rows, more: rest > 0 ? t.more(rest) : undefined })
  }
  blocks.push(target
    ? { type: 'button', label: t.openMachine(clip(target.hostname, 60)), path: machinePath(target.machineId) }
    : { type: 'button', label: t.open, path: '/' })

  return {
    subject: detail.status === 'FAILED' ? m.jobFailedSubject(name, where) : head.replace(/\.$/, ''),
    preheader: counts,
    heading: [head, sub],
    blocks,
    footer: detail.status === 'SUCCESS' ? undefined : m.becauseFailed,
  }
}

function user(t: EmailStrings, input: Input<'user'>): Variant {
  const { detail } = input
  const m = t.immediate
  const name = clip(detail.username, 60)
  const role = (value: string) => t.roles[value] ?? value
  const by = detail.by ? clip(detail.by, 60) : null
  const manage: Block = { type: 'button', label: m.manageUsers, path: '/settings/users' }

  let subject = input.title
  let heading: [string, string?]
  const blocks: Block[] = []

  if (detail.action === 'created') {
    subject = m.userCreatedSubject(name)
    heading = [m.access(name), detail.role ? m.createdAs(role(detail.role), by) : undefined]
    if (detail.role === 'viewer') blocks.push({ type: 'para', text: m.viewerHint })
  } else if (detail.action === 'role') {
    heading = [
      detail.role ? m.roleNow(name, role(detail.role)) : input.title,
      detail.previousRole ? m.roleBefore(role(detail.previousRole), by) : by ? m.changedBy(by) : undefined,
    ]
  } else if (detail.action === 'deactivated') {
    heading = [m.deactivated(name), by ? m.changedBy(by) : undefined]
  } else {
    heading = [m.blocked(name), input.description]
    if (detail.ip) blocks.push({ type: 'facts', facts: [{ label: m.address, value: detail.ip, mono: true }] })
  }
  blocks.push(manage)
  return { subject, preheader: heading[1] ?? input.description, heading, blocks }
}

function machine(t: EmailStrings, input: Input<'machine'>): Variant {
  const { detail, machineName = '', machineId } = input
  const m = t.immediate
  const registered = detail.action === 'registered'
  const blocks: Block[] = []
  if (detail.ip) blocks.push({ type: 'facts', facts: [{ label: m.address, value: detail.ip, mono: true }] })
  blocks.push(registered
    ? { type: 'button', label: t.openMachine(machineName), path: machinePath(machineId) }
    : { type: 'button', label: t.open, path: '/' })
  return {
    subject: input.title,
    preheader: input.description,
    heading: registered
      ? [m.registered(machineName), m.registeredSub]
      : [m.deleted(machineName), m.deletedSub],
    blocks,
  }
}

function server(t: EmailStrings, input: Input<'server'>): Variant {
  const m = t.immediate
  return {
    subject: input.title,
    preheader: input.description,
    heading: [m.serverHead, m.serverSub(input.detail.aheadBy)],
    blocks: [{ type: 'button', label: m.viewServerUpdate, path: '/settings/update' }],
  }
}

/** Short note for everything without a variant of its own. */
function note(t: EmailStrings, input: ImmediateInput): Variant {
  const blocks: Block[] = [{ type: 'para', text: input.description }]
  const facts = Object.entries(input.extra ?? {}).slice(0, MAX_ROWS)
    .map(([label, value]) => ({ label, value: String(value) }))
  if (facts.length) blocks.push({ type: 'facts', facts })
  blocks.push(input.machineId && input.machineName
    ? { type: 'button', label: t.openMachine(input.machineName), path: machinePath(input.machineId) }
    : { type: 'button', label: t.open, path: '/' })
  return { subject: input.title, preheader: input.description, heading: [input.title], blocks }
}

function variant(t: EmailStrings, input: ImmediateInput): Variant {
  const { detail } = input
  if (!detail) return note(t, input)
  switch (detail.kind) {
    case 'vulnerabilities':
      return detail.items.length ? vulnerabilities(t, { ...input, detail }) : note(t, input)
    case 'offline': return offline(t, { ...input, detail })
    case 'event': return securityEvent(t, { ...input, detail })
    case 'job': return job(t, { ...input, detail })
    case 'user': return user(t, { ...input, detail })
    case 'machine': return machine(t, { ...input, detail })
    case 'server': return server(t, { ...input, detail })
  }
}

export function buildImmediate(input: ImmediateInput): Mail {
  const lang = mailLang(input.lang)
  const t = getEmailStrings(lang)
  const machineName = input.machineName && clip(input.machineName, 60)
  const { footer, ...content } = variant(t, { ...input, machineName })
  return {
    lang,
    ...content,
    when: dateTime(t, input.timestamp),
    footer: footer ?? t.immediate.because(t.events[input.event]),
  }
}

export function buildTest(lang: string | undefined, now: Date): Mail {
  const code = mailLang(lang)
  const t = getEmailStrings(code)
  return {
    lang: code,
    subject: t.test.subject,
    preheader: t.test.preheader,
    when: dateTime(t, now),
    heading: t.test.heading,
    blocks: [
      { type: 'para', text: t.test.text },
      { type: 'button', label: t.test.button, path: '/settings/notifications' },
    ],
    footer: t.test.footer,
  }
}
