import { describe, expect, it } from 'vitest'
import { osvEcosystem, parseOsInfo } from '../osv-ecosystem'

describe('osvEcosystem', () => {
  it.each([
    [{ id: 'debian', versionId: '13' }, 'Debian:13'],
    [{ id: 'debian', versionId: '13.8' }, 'Debian:13'],
    [{ id: 'raspbian', versionId: '12', idLike: 'debian' }, 'Debian:12'],
    [{ id: 'ubuntu', versionId: '22.04', idLike: 'debian' }, 'Ubuntu:22.04:LTS'],
    [{ id: 'ubuntu', versionId: '24.10' }, 'Ubuntu:24.10'],
    [{ id: 'ubuntu', versionId: '23.04' }, 'Ubuntu:23.04'],
    [{ id: 'alpine', versionId: '3.19.1' }, 'Alpine:v3.19'],
    [{ id: 'rocky', versionId: '9.4', idLike: 'rhel centos fedora' }, 'Rocky Linux:9'],
    [{ id: 'almalinux', versionId: '9.4' }, 'AlmaLinux:9'],
    [{ distro: 'Debian GNU/Linux 13 (trixie)', release: '13.8' }, 'Debian:13'],
    [{ distro: 'Raspbian GNU/Linux 11 (bullseye)' }, 'Debian:11'],
    [{ distro: 'Ubuntu 22.04.4 LTS' }, 'Ubuntu:22.04:LTS'],
    [{ distro: 'Alpine Linux v3.19' }, 'Alpine:v3.19'],
    [{ distro: 'debian', release: '12.5' }, 'Debian:12'],
  ])('maps %j to %s', (os, expected) => {
    expect(osvEcosystem(os)).toBe(expected)
  })

  it.each([
    { id: 'rhel', versionId: '9.4' },
    { id: 'centos', versionId: '9' },
    { id: 'fedora', versionId: '41' },
    { id: 'arch' },
    { id: 'linuxmint', versionId: '22', idLike: 'ubuntu debian' },
    { id: 'kali', versionId: '2026.1', idLike: 'debian' },
    { id: 'debian', distro: 'Debian GNU/Linux trixie/sid' },
    { distro: 'Debian GNU/Linux trixie/sid', release: 'trixie/sid' },
    { distro: 'Linux Mint 22', release: '22' },
    { distro: 'Microsoft Windows 11 Pro', release: '10.0.26200' },
    {},
  ])('returns null for %j', (os) => {
    expect(osvEcosystem(os)).toBeNull()
  })

  it('returns null without input', () => {
    expect(osvEcosystem(null)).toBeNull()
    expect(osvEcosystem(undefined)).toBeNull()
  })
})

describe('parseOsInfo', () => {
  it('reads a JSON object', () => {
    expect(parseOsInfo('{"id":"debian","versionId":"13"}')).toEqual({ id: 'debian', versionId: '13' })
  })

  it.each([null, undefined, '', 'not json', '"text"', '[1]', 'null'])('returns null for %j', (raw) => {
    expect(parseOsInfo(raw)).toBeNull()
  })
})
