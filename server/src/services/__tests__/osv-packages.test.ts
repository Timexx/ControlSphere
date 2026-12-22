import { describe, it, expect } from 'vitest'
import { sourcePackages, type InstalledPackage } from '../osv-packages'

const pkg = (name: string, version: string, sourceName: string | null = name, sourceVersion: string | null = version): InstalledPackage =>
  ({ id: `id-${name}`, name, version, sourceName, sourceVersion })
const image = (release: string, version: string) =>
  pkg(`linux-image-${release}`, version, 'linux-signed-amd64', version.replace('-', '+'))

describe('sourcePackages', () => {
  it('asks once per source, represented by the package of the same name', () => {
    const { sources } = sourcePackages([
      pkg('libssl3t64', '3.5.1-1', 'openssl'), pkg('openssl', '3.5.1-1'), pkg('openssl-provider-legacy', '3.5.1-1', 'openssl'),
      pkg('libnss3', '2:3.1-1+b1', 'nss', '2:3.1-1'), pkg('old-agent', '1', null, null),
    ], null)
    expect(sources).toEqual([
      { name: 'openssl', version: '3.5.1-1', packageId: 'id-openssl' },
      { name: 'nss', version: '2:3.1-1', packageId: 'id-libnss3' },
    ])
  })

  it('only looks at the running kernel and notices a newer one', () => {
    const packages = [
      image('6.12.90+deb13.1-amd64', '6.12.90-2'), image('6.12.122+deb13-amd64', '6.12.122-1'),
      pkg('linux-image-amd64', '6.12.122-1', 'linux-signed-amd64', '6.12.122+1'), pkg('linux-libc-dev', '6.12.122-1', 'linux'),
    ]
    expect(sourcePackages(packages, '6.12.90+deb13.1-amd64')).toEqual({
      sources: [{ name: 'linux', version: '6.12.90-2', packageId: 'id-linux-image-6.12.90+deb13.1-amd64' }],
      uncovered: [],
      restartPending: true,
    })
    expect(sourcePackages(packages, '6.12.122+deb13-amd64').restartPending).toBe(false)
    // e.g. a container, which uses the kernel of its host
    expect(sourcePackages(packages, '6.8.0-pve').sources).toEqual([])
  })

  it('does not compare Raspberry Pi kernels with Debian versions', () => {
    const result = sourcePackages([pkg('linux-image-6.18.33+rpt-rpi-v8', '1:6.18.33-1+rpt1', 'linux')], '6.18.33+rpt-rpi-v8')
    expect(result).toEqual({ sources: [], uncovered: ['linux'], restartPending: false })
  })
})
