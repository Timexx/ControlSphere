import { describe, expect, it } from 'vitest'
import { detailFields } from '../audit-details'

describe('audit details', () => {
  it('sorts values into kinds and keeps unknown keys', () => {
    const fields = detailFields({ command: 'ls', newRole: 'admin', duration: 5, expiresAt: 0, extra: { a: 1 }, selfReset: false })
    expect(fields.map((f) => [f.key, f.kind, f.known])).toEqual([
      ['command', 'code', true], ['newRole', 'role', true], ['duration', 'duration', true],
      ['expiresAt', 'time', true], ['extra', 'text', false], ['selfReset', 'boolean', true],
    ])
    expect(fields[4].value).toBe('{"a":1}')
  })

  it('leaves out empty values and keeps broken times as text', () => {
    expect(detailFields({ a: null, b: '', c: [] })).toEqual([])
    expect(detailFields({ timestamp: 'soon' })[0]).toMatchObject({ kind: 'text', value: 'soon' })
  })
})
