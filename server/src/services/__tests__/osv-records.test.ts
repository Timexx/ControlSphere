import { describe, it, expect } from 'vitest'
import { condenseRecord, vulnerabilitiesOf, type OsvRecordData } from '../osv-records'

// Shortened answers of api.osv.dev from 2026-12-22
const DEBIAN_CVE = {
  id: 'DEBIAN-CVE-2025-11187',
  modified: '2026-12-05T16:47:45Z',
  published: '2026-01-27T16:16:14.093Z',
  upstream: ['CVE-2025-11187'],
  details: 'Issue summary: PBMAC1 parameters\u0000 are missing validation',
  severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:L/AC:L/PR:L/UI:R/S:U/C:L/I:L/A:H' }],
  affected: [
    {
      package: { name: 'openssl', ecosystem: 'Debian:13' },
      ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed: '3.5.4-1~deb13u2' }] }],
      versions: ['3.5.1-1'],
      ecosystem_specific: { urgency: 'not yet assigned' },
    },
    {
      package: { name: 'openssl', ecosystem: 'Debian:14' },
      ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed: '3.5.5-1' }] }],
    },
  ],
}
const DLA = (id: string, fixed: string, cves: string[]) => ({
  id,
  summary: 'openssl - security update',
  upstream: [...cves, ...cves.map((c) => `DEBIAN-${c}`)],
  affected: [{ package: { name: 'openssl', ecosystem: 'Debian:11' }, ranges: [{ events: [{ introduced: '0' }, { fixed }] }] }],
})
const UNIMPORTANT = {
  id: 'DEBIAN-CVE-2004-0230',
  affected: [{ package: { name: 'linux', ecosystem: 'Debian:13' }, ranges: [{ events: [{ introduced: '0' }] }], ecosystem_specific: { urgency: 'unimportant' } }],
}

function find(pkg: { ecosystem: string; name: string; version: string }, raw: any[], details: any[] = []) {
  const records = new Map<string, OsvRecordData>([...raw, ...details].map((r) => [r.id, condenseRecord(r)]))
  return vulnerabilitiesOf(pkg, raw.map((r) => r.id), records)
}

describe('vulnerabilitiesOf', () => {
  it('uses the CVE number, the score and the fix of the own distribution', () => {
    const [found, ...more] = find({ ecosystem: 'Debian:13', name: 'openssl', version: '3.5.1-1' }, [DEBIAN_CVE])
    expect(more).toEqual([])
    expect(found).toMatchObject({ cveId: 'CVE-2025-11187', severity: 'medium', score: 6.1, fixedVersion: '3.5.4-1~deb13u2' })
    expect(found.summary).toBe('Issue summary: PBMAC1 parameters are missing validation')
  })

  it('splits collective advisories and takes the severity from the single CVEs', () => {
    const detail = { ...DEBIAN_CVE, id: 'DEBIAN-CVE-2024-0727', affected: [] }
    const found = find(
      { ecosystem: 'Debian:11', name: 'openssl', version: '1.1.1w-0+deb11u1' },
      [DLA('DLA-3942-1', '1.1.1w-0+deb11u2', ['CVE-2024-0727', 'CVE-2024-2511'])],
      [detail],
    )
    expect(found.map((f) => [f.cveId, f.severity])).toEqual([['CVE-2024-0727', 'medium'], ['CVE-2024-2511', 'unknown']])
    expect(found.every((f) => f.fixedVersion === '1.1.1w-0+deb11u2')).toBe(true)
  })

  it('names the later version if a second advisory corrected the first', () => {
    const found = find({ ecosystem: 'Debian:11', name: 'openssl', version: '1.1.1w-0+deb11u1' }, [
      DLA('DLA-3942-2', '1.1.1w-0+deb11u10', ['CVE-2024-0727']),
      DLA('DLA-3942-1', '1.1.1w-0+deb11u9', ['CVE-2024-0727']),
    ])
    expect(found).toHaveLength(1)
    expect(found[0].fixedVersion).toBe('1.1.1w-0+deb11u10')
  })

  it('leaves out what Debian calls unimportant, withdrawn records and other packages', () => {
    const linux = { ecosystem: 'Debian:13', name: 'linux', version: '6.12.41-1' }
    expect(find(linux, [UNIMPORTANT])).toEqual([])
    expect(find(linux, [DEBIAN_CVE])).toEqual([])
    expect(find({ ...linux, name: 'openssl', version: '3.5.1-1' }, [{ ...DEBIAN_CVE, withdrawn: '2026-01-01T00:00:00Z' }])).toEqual([])
  })

  it('has no fixed version while there is none', () => {
    const open = { ...DEBIAN_CVE, affected: [{ package: { name: 'openssl', ecosystem: 'Debian:13' }, ranges: [{ events: [{ introduced: '0' }] }] }] }
    expect(find({ ecosystem: 'Debian:13', name: 'openssl', version: '3.5.1-1' }, [open])[0].fixedVersion).toBeNull()
  })

  it('keeps advisories without any CVE under their own number', () => {
    const [found] = find({ ecosystem: 'Debian:11', name: 'openssl', version: '1' }, [DLA('DLA-1-1', '2', [])])
    expect(found.cveId).toBe('DLA-1-1')
  })
})
