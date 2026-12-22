import { describe, expect, it } from 'vitest'
import { linkName, linkSuggestions, normalizeLinkUrl } from '../link-name'

describe('normalizeLinkUrl', () => {
  it('adds https and keeps http', () => {
    expect(normalizeLinkUrl(' grafana.example.org ')).toBe('https://grafana.example.org')
    expect(normalizeLinkUrl('nas:5000')).toBe('https://nas:5000')
    expect(normalizeLinkUrl('http://10.0.0.1:8080/x')).toBe('http://10.0.0.1:8080/x')
  })

  it('accepts nothing but http and https', () => {
    for (const bad of ['javascript:alert(1)', 'JavaScript://x', 'data:text/html,x', 'file:///etc/passwd', 'ftp://host', 'a b', '']) {
      expect(normalizeLinkUrl(bad)).toBeNull()
    }
  })
})

describe('linkName', () => {
  it('takes the name from the address', () => {
    expect(linkName('https://www.example.org')).toBe('Example')
    expect(linkName('grafana.home.lan')).toBe('Grafana')
    expect(linkName('http://192.168.1.2:3000')).toBe('App')
    expect(linkName('javascript:alert(1)')).toBe('')
  })
})

describe('linkSuggestions', () => {
  const ports = [22, 80, 8080, 8443].map((port) => ({ port, proto: 'tcp' }))
  const machine = { ip: '10.0.0.5', hostname: 'web' }

  it('offers open web ports that are not linked', () => {
    expect(linkSuggestions(ports, machine, ['http://web:8080', 'http://elsewhere'])).toEqual([
      'http://10.0.0.5',
      'https://10.0.0.5:8443',
    ])
  })
})
