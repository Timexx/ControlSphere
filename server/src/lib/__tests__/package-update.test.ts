import { describe, it, expect } from 'vitest'
import { buildPackageUpdate } from '../package-update'

const apt = (...names: string[]) => names.map((name) => ({ name, manager: 'apt' }))
const DANGEROUS = ['-o=x', 'a;id', 'a b', '$(id)', '']

describe('buildPackageUpdate', () => {
  it('never puts a dangerous name into the command', () => {
    const command = buildPackageUpdate(apt('curl', ...DANGEROUS), false)!
    expect(command.endsWith('install --only-upgrade curl')).toBe(true)
    for (const name of DANGEROUS.filter(Boolean)) expect(command).not.toContain(name)
  })

  it.each([false, true])('returns null if only dangerous names remain (all=%s)', (all) => {
    expect(buildPackageUpdate(apt(...DANGEROUS), all)).toBeNull()
  })

  it.each([false, true])('apt runs without questions and without sudo (all=%s)', (all) => {
    const command = buildPackageUpdate(apt('curl'), all)!
    expect(command).toContain('DEBIAN_FRONTEND=noninteractive')
    expect(command).toContain('--force-confold')
    expect(command).not.toContain('sudo')
  })

  it('treats apt-get as apt', () => {
    expect(buildPackageUpdate([{ name: 'curl', manager: 'apt-get' }], false)).toBe(buildPackageUpdate(apt('curl'), false))
  })

  it('returns null for an unknown manager', () => {
    expect(buildPackageUpdate([{ name: 'thing', manager: 'registry' }], false)).toBeNull()
    expect(buildPackageUpdate([{ name: 'thing', manager: 'registry' }], true)).toBeNull()
  })

  it('builds one command per manager and leaves out unknown ones', () => {
    const command = buildPackageUpdate([
      { name: 'curl', manager: 'apt' },
      { name: 'bash', manager: 'dnf' },
      { name: 'thing', manager: 'registry' },
    ], false)!
    const lines = command.split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('--only-upgrade curl')
    expect(lines[1]).toBe('dnf -y upgrade bash')
    expect(command).not.toContain('thing')
  })
})
