import { describe, it, expect } from 'vitest'
import { planPackages, readPackages } from '../package-sync'

const row = (id: string, data: object) =>
  ({ id, arch: '', version: '1', sourceName: null, sourceVersion: null, manager: 'apt', status: 'installed', name: id, ...data })

describe('planPackages', () => {
  it('writes only differences', () => {
    const existing = [row('same', { arch: 'amd64' }), row('newer', { arch: 'amd64' }), row('gone', { arch: 'amd64' })]
    const plan = planPackages(existing, readPackages([
      { name: 'same', arch: 'amd64', version: '1', manager: 'apt' },
      { name: 'newer', arch: 'amd64', version: '2', manager: 'apt' },
      { name: 'added', arch: 'amd64', version: '1', manager: 'apt' },
    ]))
    expect(plan.update).toEqual([{ id: 'newer', data: expect.objectContaining({ version: '2' }) }])
    expect(plan.create.map((p) => p.name)).toEqual(['added'])
    expect(plan.remove).toEqual(['gone'])
  })

  it('takes over the row of an older agent and keeps architectures apart', () => {
    const reported = readPackages(['amd64', 'i386'].map((arch) => ({ name: 'libc6', arch, version: '1', manager: 'apt' })))
    const first = planPackages([row('libc6', {})], reported)
    expect(first.update).toEqual([{ id: 'libc6', data: expect.objectContaining({ arch: 'amd64' }) }])
    expect(first.create.map((p) => p.arch)).toEqual(['i386'])
    const second = planPackages([row('a', { name: 'libc6', arch: 'amd64' }), row('b', { name: 'libc6', arch: 'i386' })], reported)
    expect(second).toEqual({ create: [], update: [], remove: [] })
  })

  it('ignores entries without name or version', () => {
    expect(readPackages([null, {}, { name: 'a' }, { name: 'b', version: 5 }, 'x'])).toEqual([])
  })
})
