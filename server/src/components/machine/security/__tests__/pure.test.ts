import { describe, expect, it } from 'vitest'
import { checkReasonKey } from '../check-reason'
import { csvCell, csvFileName, toCsv } from '@/lib/csv'
import { groupEvents, parseEventMessage, SSH_FIXES } from '../event-text'
import { readDetails } from '../history-entry'
import { sourceName } from '../source-name'
import { defaultTab, defaultVulnFilter, tabFromHash } from '../tab-state'
import { updateCommand } from '../update-command'

describe('sourceName', () => {
  it('names the kernel sources', () => {
    for (const name of ['linux', 'linux-signed', 'linux-signed-amd64', 'linux-signed-arm64']) {
      expect(sourceName(name, 'Kernel')).toBe('Kernel')
    }
  })
  it('leaves other packages alone', () => {
    expect(sourceName('linux-firmware', 'Kernel')).toBe('linux-firmware')
    expect(sourceName('util-linux', 'Kernel')).toBe('util-linux')
  })
})

describe('parseEventMessage', () => {
  it('reads SSH findings', () => {
    const password = parseEventMessage('drift', 'Config drift detected: PasswordAuthentication = yes (expected: no)')
    expect(password).toMatchObject({ kind: 'passwordLogin', found: 'PasswordAuthentication = yes', expected: 'no' })
    expect(SSH_FIXES[password.kind]).toContain('PasswordAuthentication no')
    expect(parseEventMessage('drift', 'Config drift detected: PermitRootLogin = without-password (expected: no)').kind).toBe('rootKey')
    expect(parseEventMessage('drift', 'Config drift detected: PermitRootLogin = yes (expected: no)').kind).toBe('rootPassword')
  })
  it('reads files and logins', () => {
    expect(parseEventMessage('integrity', 'File modified: /etc/hosts')).toMatchObject({ kind: 'fileModified', found: '/etc/hosts' })
    expect(parseEventMessage('integrity', '7 files changed by package updates: a, b and 2 more')).toMatchObject({
      kind: 'packageFiles',
      values: { count: 7 },
      found: 'a, b, +2',
    })
    expect(parseEventMessage('failed_auth', '12 failed login attempts from 10.0.0.1 within 15 minutes').values).toEqual({
      count: 12,
      source: '10.0.0.1',
      minutes: 15,
    })
    expect(parseEventMessage('root_login', 'Login as root from 10.0.0.1').kind).toBe('rootLogin')
  })
  it('keeps unknown messages unknown', () => {
    expect(parseEventMessage('audit', 'something new').kind).toBe('unknown')
    expect(parseEventMessage('drift', 'something new').kind).toBe('unknown')
  })
})

describe('groupEvents', () => {
  it('groups by type and message and keeps the worst severity', () => {
    const event = { type: 'drift', message: 'm', status: 'open' }
    const groups = groupEvents([
      { ...event, id: '1', severity: 'low', createdAt: '2026-01-02' },
      { ...event, id: '2', severity: 'high', createdAt: '2026-01-01' },
      { ...event, id: '3', severity: 'low', message: 'other', createdAt: '2026-01-01' },
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({ ids: ['1', '2'], severity: 'high', newest: '2026-01-02', oldest: '2026-01-01' })
  })
})

describe('csv', () => {
  it('quotes every cell', () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"')
  })
  it('defuses formulas', () => {
    for (const value of ['=1+1', '+1', '-1', '@x', '\tx']) expect(csvCell(value)).toBe(`"'${value}"`)
  })
  it('starts with a byte order mark', () => {
    expect(toCsv([['a', 'b']])).toBe('\uFEFF"a","b"\r\n')
  })
  it('builds a safe file name', () => {
    const date = new Date('2026-03-04T10:00:00Z')
    expect(csvFileName('packages', '../web 01/x', date)).toBe('packages-web-01-x-2026-03-04.csv')
    expect(csvFileName('packages', '', date)).toBe('packages-2026-03-04.csv')
  })
})

describe('tab state', () => {
  it('reads the hash', () => {
    expect(tabFromHash('#pakete')).toBe('pakete')
    expect(tabFromHash('#other')).toBeNull()
  })
  it('picks the default tab', () => {
    expect(defaultTab(true, 3)).toBe('luecken')
    expect(defaultTab(false, 3)).toBe('ereignisse')
    expect(defaultTab(false, 0)).toBe('pruefungen')
  })
  it('picks the first filter that is not empty', () => {
    expect(defaultVulnFilter([{ critical: 0, high: 2 }])).toBe('high')
    expect(defaultVulnFilter([{ critical: 1, high: 0 }])).toBe('critical')
    expect(defaultVulnFilter([])).toBe('all')
  })
})

describe('small helpers', () => {
  it('offers commands only for plain package names', () => {
    expect(updateCommand('apt', 'libc6')).toContain('--only-upgrade libc6')
    expect(updateCommand('apt', 'a; rm -rf /')).toBeNull()
    expect(updateCommand('winget', '-x')).toBeNull()
    expect(updateCommand(null, 'libc6')).toBeNull()
  })
  it('translates check reasons', () => {
    expect(checkReasonKey({ id: 'vulnerabilities', detail: 'unsupported_system' }, true)).toBe('reason.unsupportedWindows')
    expect(checkReasonKey({ id: 'config', detail: 'no SSH server installed' }, false)).toBe('agent.noSshServer')
    expect(checkReasonKey({ id: 'config', detail: 'exit status 1' }, false)).toBeNull()
  })
  it('reads audit details', () => {
    expect(readDetails('{"triggeredBy":"kim","command":"uptime"}')).toEqual({ user: 'kim', command: 'uptime', raw: null })
    expect(readDetails('plain').raw).toBe('plain')
  })
})
