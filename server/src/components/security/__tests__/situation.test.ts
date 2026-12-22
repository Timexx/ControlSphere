import { describe, expect, it } from 'vitest'
import type { SecurityCheck } from '@/lib/security-checks'
import type { Finding, SecuritySource, SecuritySources } from '@/types/overview'
import {
  buildHeadline, coverageCells, kernelCritical, machineHref, shownStatus, sortFindings, sortMachines, sourceRows,
  type SecurityMachine,
} from '../situation'

const checks: SecurityCheck[] = (['packages', 'integrity', 'config', 'logins', 'vulnerabilities'] as const)
  .map((id) => ({ id, status: 'ok', detail: null, at: null }))

const counts = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0, total: 0, unfixed: 0 }

const machine = (id: string, patch: Partial<SecurityMachine> = {}): SecurityMachine => ({
  machineId: id,
  hostname: id,
  agentStatus: 'online',
  securityStatus: 'good',
  openEvents: 0,
  highestSeverity: 'info',
  lastScanAt: null,
  securityUpdates: 0,
  vulnerabilities: counts,
  checks,
  ...patch,
})

const source = (name: string, critical: number, high = 0, total = critical + high): SecuritySource =>
  ({ name, machineIds: ['a'], critical, high, total })

const found = (patch: Partial<SecuritySources> = {}): SecuritySources =>
  ({ critical: 0, high: 0, total: 0, unfixed: 0, sources: [], ...patch })

const finding = (type: string, severity: Finding['severity'], machineIds: string[]): Finding =>
  ({ type, severity, message: type, machineIds })

describe('buildHeadline', () => {
  it('never calls offline machines clean', () => {
    const offline = machine('a', { agentStatus: 'offline' })
    expect(buildHeadline([offline], found()).title.key).toBe('noneChecked')
    expect(buildHeadline([offline, machine('b')], found())).toEqual({
      title: { key: 'clean' },
      details: [{ key: 'unchecked', values: { count: 1 } }],
    })
  })

  it('does not claim anything without the numbers', () => {
    expect(buildHeadline([machine('a')], null).title.key).toBe('unknown')
  })

  it('names the kernel only when it causes most critical gaps', () => {
    const data = found({ critical: 10, sources: [source('linux', 9), source('openssl', 1)] })
    expect(buildHeadline([machine('a')], data).title.key).toBe('kernel')
    const mixed = found({ critical: 10, sources: [source('linux', 5), source('openssl', 5)] })
    expect(buildHeadline([machine('a')], mixed).title.key).toBe('criticalOnly')
  })

  it('counts high gaps and open findings', () => {
    expect(buildHeadline([machine('a')], found({ high: 2 })).title.key).toBe('high')
    const open = machine('a', { openEvents: 1, highestSeverity: 'high' })
    expect(buildHeadline([open], found()).title.key).toBe('findings')
  })
})

describe('kernelCritical', () => {
  it('is only a lower bound with several kernel sources', () => {
    expect(kernelCritical([source('linux', 4), source('linux-signed-amd64', 6)])).toEqual({ count: 6, exact: false })
    expect(kernelCritical([source('linux-pam', 4)])).toEqual({ count: 0, exact: true })
  })
})

describe('lists', () => {
  it('puts the worst machine first', () => {
    const list = [
      machine('good'),
      machine('off', { agentStatus: 'offline' }),
      machine('bad', { securityStatus: 'critical' }),
    ]
    expect(sortMachines(list).map((m) => m.machineId)).toEqual(['bad', 'off', 'good'])
    expect(shownStatus(list[1])).toBe('unknown')
  })

  it('filters sources by severity', () => {
    const sources = [source('a', 0, 0, 7), source('b', 0, 2), source('c', 1)]
    expect(sourceRows(sources, 'critical').map((row) => row.source.name)).toEqual(['c'])
    expect(sourceRows(sources, 'high').map((row) => row.source.name)).toEqual(['c', 'b'])
    expect(sourceRows(sources, 'all').map((row) => row.source.name)).toEqual(['a', 'b', 'c'])
  })

  it('sorts findings by severity, then reach', () => {
    const list = [finding('x', 'low', ['a', 'b']), finding('y', 'high', ['a']), finding('z', 'high', ['a', 'b'])]
    expect(sortFindings(list).map((f) => f.type)).toEqual(['z', 'y', 'x'])
  })

  it('encodes the machine id in links', () => {
    expect(machineHref('a/b', 'luecken')).toBe('/machine/a%2Fb#luecken')
  })
})

describe('coverageCells', () => {
  const states = (m: SecurityMachine, findings: Finding[] | null) => coverageCells(m, findings).map((c) => c.state)

  it('shows an offline machine as not checked', () => {
    expect(new Set(states(machine('a', { agentStatus: 'offline' }), []))).toEqual(new Set(['offline']))
  })

  it('does not report event checks as fine without the findings', () => {
    expect(states(machine('a'), null)).toEqual(['ok', 'unknown', 'unknown', 'unknown', 'ok'])
  })

  it('assigns findings to their check', () => {
    expect(states(machine('a'), [finding('drift', 'medium', ['a'])])).toEqual(['ok', 'ok', 'finding', 'ok', 'ok'])
  })
})
