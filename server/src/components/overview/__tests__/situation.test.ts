import { describe, expect, it } from 'vitest'
import type { Finding, Situation } from '@/types/overview'
import { buildHeadline, buildTasks, machineTone, updateOrder, type OverviewMachine } from '../situation'

const machine = (id: string, extra: Partial<OverviewMachine> = {}): OverviewMachine => ({
  id,
  hostname: id,
  ip: `ip-${id}`,
  osInfo: null,
  agentVersion: '2',
  status: 'online',
  lastSeen: '2026-01-01T00:00:00Z',
  metrics: [],
  ...extra,
})

const state = (machineId: string, securityUpdates = 0, restartPending = false) => ({
  machineId, securityUpdates, restartPending, critical: 0, high: 0, kernel: null,
})

const finding = (severity: Finding['severity'], ids: string[], message = 'x'): Finding => ({
  type: 'drift', severity, message, machineIds: ids,
})

const situation = (extra: Partial<Situation> = {}): Situation => ({
  critical: 0, topSource: null, machines: [], findings: [], ...extra,
})

const machines = [machine('a'), machine('b'), machine('c', { status: 'offline' })]

describe('buildHeadline', () => {
  it('claims nothing without a situation', () => {
    expect(buildHeadline(machines, null)).toEqual({ first: { key: 'unknown', count: 0 }, quiet: null, offline: 1 })
  })

  it('prefers updates over restarts', () => {
    const s = situation({ machines: [state('a', 3), state('b', 0, true)] })
    expect(buildHeadline(machines, s)).toEqual({ first: { key: 'updates', count: 1 }, quiet: 0, offline: 1 })
  })

  it('counts machines with severe findings', () => {
    const s = situation({ findings: [finding('high', ['a'])] })
    expect(buildHeadline(machines, s).first).toEqual({ key: 'findings', count: 1 })
  })

  it('is calm with medium findings only', () => {
    const s = situation({ findings: [finding('medium', ['a'])] })
    expect(buildHeadline(machines, s)).toMatchObject({ first: { key: 'calm' }, quiet: 2 })
  })
})

describe('buildTasks', () => {
  it('returns at most three tasks and keeps the agent task', () => {
    const s = situation({
      machines: [state('a', 1)],
      findings: [
        finding('medium', ['a', 'b'], 'PasswordAuthentication yes'),
        finding('critical', ['a'], 'other'),
        finding('low', ['a'], 'low'),
      ],
    })
    const tasks = buildTasks([...machines, machine('d', { agentVersion: null })], s, '2')
    expect(tasks.map((t) => t.kind)).toEqual(['updates', 'finding', 'agent'])
    expect(tasks[1]).toMatchObject({ finding: { message: 'other' } })
  })

  it('asks for a reinstall of offline machines with an old agent only', () => {
    const list = [
      machine('a', { agentVersion: '1' }),
      machine('b', { agentVersion: '1', status: 'offline' }),
      machine('c', { status: 'offline' }),
    ]
    expect(buildTasks(list, situation(), '2')).toMatchObject([{ kind: 'agent', machineIds: ['b'] }])
    expect(buildTasks(list, situation(), null)).toEqual([])
  })
})

describe('machineTone', () => {
  it('reflects updates, restart and offline', () => {
    const s = situation({ machines: [state('a', 2), state('b', 0, true)] })
    expect(machines.map((m) => machineTone(m, s))).toEqual(['crit', 'warn', 'off'])
  })
})

describe('updateOrder', () => {
  it('puts the own machine last', () => {
    const s = situation({ machines: [state('a', 9), state('b', 1), state('c', 5)] })
    expect(updateOrder(machines, s, ['a', 'b', 'c'], 'ip-a').map((e) => e.machine.id)).toEqual(['c', 'b', 'a'])
  })
})
