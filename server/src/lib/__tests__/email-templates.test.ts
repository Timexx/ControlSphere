import { describe, it, expect } from 'vitest'
import {
  NOTIFICATION_EVENTS,
  renderDigestEmail,
  renderImmediateEmail,
  renderTestEmail,
  type DigestItem,
  type NotificationEventKey,
} from '../email-templates'
import type { ImmediateDetail } from '../email/immediate'
import type { ReportMachine, ReportSituation } from '../email/report'
import { EMAIL_STRINGS } from '../email/strings'

/** The logo is the only image a mail may contain. */
const images = (html: string) => html.split(/<img/i).slice(1).map((rest) => /^[^>]*?src="?([^"\s>]*)/.exec(rest)?.[1])

const URL = 'http://cs.local:3000'
const NOW = new Date(2026, 11, 23, 7, 0)
const EVENTS = Object.keys(NOTIFICATION_EVENTS) as NotificationEventKey[]
const HOSTILE = '"><img src=x onerror=alert(1)><a href="http://evil.example">\r\nBcc: x@evil.example'

const item = (event: NotificationEventKey, host?: string, over: Partial<DigestItem> = {}): DigestItem => ({
  event,
  title: host ? `${event}: ${host}` : event,
  description: 'description',
  machineName: host,
  machineId: host,
  timestamp: NOW,
  ...over,
})

const machine = (id: string, over: Partial<ReportMachine> = {}): ReportMachine => ({
  id,
  hostname: id,
  online: true,
  agentVersion: '1.0.0',
  securityUpdates: 0,
  restartPending: false,
  ...over,
})

const situation = (machines: ReportMachine[], over: Partial<ReportSituation> = {}): ReportSituation => ({
  machines,
  critical: 0,
  findings: [],
  latestAgent: '1.0.0',
  ...over,
})

const report = (over: Partial<Parameters<typeof renderDigestEmail>[0]> = {}) =>
  renderDigestEmail({ items: [item('agentOffline', 'web')], date: NOW, serverUrl: URL, lang: 'en', ...over })

const hrefs = (html: string) => Array.from(html.matchAll(/href="([^"]*)"/g), (m) => m[1])

const DETAILS: Array<[NotificationEventKey, ImmediateDetail]> = [
  ['criticalCve', {
    kind: 'vulnerabilities', critical: 1, high: 0,
    items: [{ cveId: HOSTILE, severity: 'critical', packageName: HOSTILE, fixedVersion: HOSTILE, installedVersion: HOSTILE, description: HOSTILE, score: 9.8 }],
  }],
  ['agentOffline', { kind: 'offline', others: 0, lastSeen: NOW, cpu: 3, ram: 21, uptimeSeconds: 345600, bars: [[10, 'normal'], [3, 'off']] }],
  ['securityEvent', { kind: 'event', type: 'failed_auth', message: HOSTILE, sourceIp: HOSTILE, sourceHost: HOSTILE, attempts: 11, lastAttempt: NOW }],
  ['integrityViolation', { kind: 'event', type: 'integrity', message: HOSTILE, path: HOSTILE }],
  ['bulkJobCompleted', {
    kind: 'job', name: HOSTILE, status: 'FAILED', total: 2, succeeded: 0, failed: 1,
    rows: [{ hostname: HOSTILE, machineId: HOSTILE, status: 'FAILED', error: HOSTILE }, { hostname: 'b', machineId: 'b', status: 'SKIPPED' }],
  }],
  ['userCreated', { kind: 'user', action: 'created', username: HOSTILE, role: 'viewer', by: HOSTILE }],
  ['userRoleChanged', { kind: 'user', action: 'role', username: HOSTILE, role: HOSTILE, previousRole: 'user', by: HOSTILE }],
  ['loginBlocked', { kind: 'user', action: 'blocked', username: HOSTILE, ip: HOSTILE }],
  ['agentRegistered', { kind: 'machine', action: 'registered', ip: HOSTILE }],
  ['machineDeleted', { kind: 'machine', action: 'deleted' }],
  ['serverUpdateAvailable', { kind: 'server', aheadBy: 3 }],
]

const immediate = (event: NotificationEventKey, detail?: ImmediateDetail, lang = 'en') =>
  renderImmediateEmail({
    event, detail, lang,
    title: HOSTILE, description: HOSTILE, machineName: HOSTILE, machineId: HOSTILE,
    severity: 'high', timestamp: NOW, extra: { [HOSTILE]: HOSTILE }, serverUrl: URL,
  })

describe('escaping', () => {
  const variants: Array<[NotificationEventKey, ImmediateDetail | undefined]> = [
    ...DETAILS, ...EVENTS.map((e): [NotificationEventKey, undefined] => [e, undefined]),
  ]

  it.each(variants)('keeps hostile values of %s inert', (event, detail) => {
    const { html, subject } = immediate(event, detail)
    expect(images(html)).toEqual(['cid:logo@controlsphere'])
    expect(html).not.toContain('<a href="http://evil')
    expect(hrefs(html).every((href) => href.startsWith(`${URL}/`))).toBe(true)
    expect(subject).not.toMatch(/[\r\n]/)
  })

  it('keeps hostile host names and messages of the report inert', () => {
    const { html } = report({
      items: [item('securityEvent', HOSTILE, { tag: HOSTILE }), item('securityEvent', 'b', { tag: HOSTILE })],
      situation: situation([machine(HOSTILE, { securityUpdates: 1 })], {
        findings: [{ type: 'drift', severity: 'high', message: HOSTILE, machineIds: [HOSTILE] }],
      }),
    })
    expect(images(html)).toEqual(['cid:logo@controlsphere'])
    expect(hrefs(html).every((href) => href.startsWith(`${URL}/`))).toBe(true)
  })

  it.each([null, 'javascript:alert(1)', 'not a url'])('has no links with the server url %s', (serverUrl) => {
    expect(hrefs(report({ serverUrl }).html)).toEqual([])
  })
})

describe('report', () => {
  const ssh = { type: 'drift', severity: 'medium', message: 'PasswordAuthentication is enabled', machineIds: ['a', 'b'] }

  it('names updates and offline machines, with three to-dos', () => {
    const { subject, text } = report({
      lang: 'de',
      situation: situation(
        [
          machine('a', { securityUpdates: 4 }),
          machine('b', { securityUpdates: 1 }),
          machine('c'),
          machine('d', { online: false, agentVersion: null }),
        ],
        { critical: 444, findings: [ssh] },
      ),
    })
    expect(subject).toBe('2 Maschinen brauchen Updates, 1 ist offline')
    expect(text).toContain('Zwei Maschinen brauchen Updates.\nEine läuft ruhig, eine ist offline.')
    expect(text).toContain('1. 2 Maschinen aktualisieren\n   a und b. Schließt 444 kritische Lücken.')
    expect(text).toContain('2. SSH-Anmeldung mit Passwort abschalten\n   2 Maschinen, Schweregrad mittel')
    expect(text).toContain('3. Agent neu installieren\n   d, offline')
  })

  it.each([
    [[machine('a')], 'Everything runs quietly'],
    [[machine('a', { online: false }), machine('b', { online: false })], '2 machines are offline'],
    [[machine('a', { restartPending: true })], '1 machine is waiting for a restart'],
    [[machine('a', { securityUpdates: 1 })], '1 machine needs updates'],
  ])('states the situation in the subject', (machines, expected) => {
    expect(report({ situation: situation(machines) }).subject).toBe(expected)
  })

  it('is complete without situation and pulse', () => {
    const { subject, text } = report({ situation: null, pulse: null })
    expect(subject).toBe('1 event since the last report')
    expect(text).not.toContain('TO DO')
    expect(text).toContain('agentOffline: web')
  })

  it('lists equal events of several machines in one line', () => {
    const { text } = report({ items: [item('agentOffline', 'web'), item('agentOffline', 'db')] })
    expect(text).toContain('Went offline: web and db')
    expect(text).not.toContain('agentOffline: web')
  })

  it('shows at most twelve lines', () => {
    const items = Array.from({ length: 20 }, (_, i) => item('userCreated', undefined, { title: `user ${i}` }))
    const { text } = report({ items })
    expect(text.match(/^- /gm)).toHaveLength(12)
    expect(text).toContain('and 8 more')
  })

  it('names the schedule of the config', () => {
    const { text } = report({ schedule: { hour: 7, minute: 5, days: [0, 1, 3] } })
    expect(text).toContain('at 07:05 on Mon, Wed and Sun.')
  })

  it('stays below 90 KB with 200 entries on 50 machines', () => {
    const hosts = Array.from({ length: 50 }, (_, i) => `${'long-host-name-'.repeat(10)}${i}`)
    const items = Array.from({ length: 200 }, (_, i) =>
      item(EVENTS[i % EVENTS.length], hosts[i % 50], { title: `${'x'.repeat(2000)} ${i}`, tag: `tag ${i % 30}` }))
    const { html } = report({
      items,
      situation: situation(hosts.map((h) => machine(h, { securityUpdates: 1, online: false })), {
        findings: [{ type: 'drift', severity: 'high', message: 'y'.repeat(5000), machineIds: hosts }],
      }),
      pulse: {
        buckets: Array.from({ length: 48 }, () => ({ average: 50, peak: 90 })),
        busiest: { hostname: hosts[0], percent: 90, time: NOW },
      },
    })
    expect(Buffer.byteLength(html)).toBeLessThan(90_000)
  })
})

describe('languages', () => {
  const shape = (value: unknown): unknown =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]).sort())
      : Array.isArray(value) ? value.length : typeof value

  it('both have all texts', () => {
    expect(shape(EMAIL_STRINGS.de)).toEqual(shape(EMAIL_STRINGS.en))
  })

  it.each(['de', 'en'])('renders every mail in %s', (lang) => {
    const mails = [
      ...DETAILS.map(([event, detail]) => immediate(event, detail, lang)),
      renderTestEmail(URL, lang),
    ]
    for (const mail of mails) {
      expect(mail.subject).not.toContain('ControlSphere:')
      expect(mail.html).toContain(`<html lang="${lang}">`)
      expect(mail.html).toContain('prefers-color-scheme: dark')
      expect(mail.text).not.toContain('undefined')
      expect(mail.html).not.toContain('undefined')
    }
  })
})
