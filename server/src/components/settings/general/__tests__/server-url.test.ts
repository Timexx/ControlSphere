import { describe, expect, it } from 'vitest'
import { addressProblem, normalizeAddress, saveProblem } from '../server-url'

describe('server address', () => {
  it('trims spaces and trailing slashes', () => {
    expect(normalizeAddress('  http://10.0.0.1:3000//  ')).toBe('http://10.0.0.1:3000')
  })

  it('accepts hosts with and without port', () => {
    for (const address of ['http://10.0.0.1:3000', 'https://control.example.com/', 'http://[fd00::1]:3000']) {
      expect(addressProblem(address)).toBeNull()
    }
  })

  it('names what is wrong', () => {
    expect(addressProblem('   ')).toBe('empty')
    expect(addressProblem('10.0.0.1:3000')).toBe('scheme')
    expect(addressProblem('ftp://host')).toBe('scheme')
    expect(addressProblem('http://host/sphere')).toBe('path')
    expect(addressProblem('http://host?a=1')).toBe('path')
    expect(addressProblem('http://user@host')).toBe('host')
    expect(addressProblem('http://my host')).toBe('host')
    expect(addressProblem('http://host:99999')).toBe('host')
  })

  it('reads the refusal of the server', () => {
    expect(saveProblem(403, 'Forbidden')).toBe('forbidden')
    expect(saveProblem(400, 'serverUrl must start with http:// or https://')).toBe('scheme')
    expect(saveProblem(500, 'Internal Server Error')).toBe('failed')
    expect(saveProblem(null, null)).toBe('failed')
  })
})
