import { describe, expect, it } from 'vitest'
import { defaultForm, fieldErrors, formFromJob, jobBody, parseWhole, usesSelection } from '../form'
import { appendOutput, applyUpdate, countOf, durationSeconds, errorKey, mergeLoaded } from '../progress'
import { families, onlineIds, osFamily, selectedMachines, toggle } from '../selection'
import type { Execution, Job, Machine } from '../types'

const machine = (id: string, status: string, distro: string): Machine =>
  ({ id, hostname: id, ip: '10.0.0.1', status, osInfo: JSON.stringify({ distro }) })

const job: Job = {
  id: 'j', name: 'x', command: 'df -h', mode: 'rolling', status: 'SUCCESS', targetType: 'group', groupId: 'g',
  totalTargets: 2, strategy: { timeoutSeconds: 90, concurrency: 5 }, createdAt: '2026-01-01T00:00:00Z',
}

const execution = (id: string, status: Execution['status'], output = ''): Execution =>
  ({ id, machineId: `m-${id}`, status, output })

describe('form', () => {
  it('accepts only whole numbers within the limits', () => {
    expect(parseWhole('50', 'concurrency')).toBe(50)
    for (const text of ['', '0', '51', '1.5', '-1', '1e1']) expect(parseWhole(text, 'concurrency')).toBeNull()
    expect(parseWhole('0', 'waitSeconds')).toBe(0)
  })

  it('reports empty fields, but not hidden ones', () => {
    const form = { ...defaultForm(), batchSize: '', timeoutMinutes: '' }
    expect(fieldErrors(form)).toEqual({ timeoutMinutes: 'empty' })
    expect(fieldErrors({ ...form, mode: 'rolling' })).toEqual({ batchSize: 'empty', timeoutMinutes: 'empty' })
  })

  it('takes over a job and keeps its targets', () => {
    const form = formFromJob(job)
    expect(form).toMatchObject({ command: 'df -h', mode: 'rolling', concurrency: '5', timeoutMinutes: '2', batchSize: '2' })
    expect(usesSelection(job)).toBe(false)
    expect(jobBody(form, job, ['a'])).toEqual({
      command: 'df -h', mode: 'rolling', targetType: 'group', groupId: 'g',
      strategy: { concurrency: 5, batchSize: 2, waitSeconds: 60, stopOnFailurePercent: 50, timeoutSeconds: 120 },
    })
    expect(jobBody(form, null, ['a'])).toMatchObject({ targetType: 'adhoc', machineIds: ['a'] })
  })
})

describe('selection', () => {
  const machines = [machine('a', 'online', 'Ubuntu'), machine('b', 'offline', 'Debian'), machine('c', 'online', 'Microsoft Windows 11')]

  it('takes online machines only', () => {
    expect(onlineIds(machines)).toEqual(['a', 'c'])
    expect(selectedMachines(machines, new Set(['a', 'b'])).map((m) => m.id)).toEqual(['a'])
    expect([...toggle(new Set(['a']), 'a')]).toEqual([])
  })

  it('tells the systems apart', () => {
    expect(osFamily(null)).toBe('unknown')
    expect(families(machines)).toEqual({ windows: true, linux: true })
  })
})

describe('progress', () => {
  it('updates one execution only', () => {
    const next = applyUpdate([execution('1', 'RUNNING'), execution('2', 'RUNNING')], { executionId: '2', status: 'FAILED', exitCode: 1 })
    expect(next.map((e) => e.status)).toEqual(['RUNNING', 'FAILED'])
    expect(countOf(next)).toEqual({ total: 2, done: 1, succeeded: 0, unsuccessful: 1 })
  })

  it('appends output', () => {
    expect(appendOutput([execution('1', 'RUNNING', 'a')], new Map([['1', 'b']]))[0].output).toBe('ab')
  })

  it('does not fall back to an older snapshot', () => {
    expect(mergeLoaded([execution('1', 'RUNNING', 'abc')], [execution('1', 'RUNNING', 'a')])[0].output).toBe('abc')
    expect(mergeLoaded([execution('1', 'SUCCESS', 'abc')], [execution('1', 'RUNNING', 'a')])[0].status).toBe('SUCCESS')
    expect(mergeLoaded([execution('1', 'RUNNING', 'abcabc')], [execution('1', 'SUCCESS', 'abc')])[0].output).toBe('abc')
  })

  it('reads server sentences and durations', () => {
    expect(errorKey('Command failed with exit code 2')).toEqual({ key: 'exitCode', code: '2' })
    expect(errorKey('Agent offline')).toEqual({ key: 'offline' })
    expect(errorKey('toString')).toBeNull()
    expect(durationSeconds({ startedAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-01T00:00:04Z' })).toBe(4)
    expect(durationSeconds({ startedAt: null, completedAt: null })).toBeNull()
  })
})
