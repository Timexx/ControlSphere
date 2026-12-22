import { describe, expect, it } from 'vitest'
import { compareDebianVersions } from '../debian-version'

describe('compareDebianVersions', () => {
  it.each([
    ['1.0~rc1', '1.0'],
    ['1.0~~', '1.0~'],
    ['1.0', '1.0+deb13u1'],
    ['2.0', '1:1.0'],
    ['2.41-12+deb13u4', '2.41-12+deb13u6'],
    ['1.1.1w-0+deb11u1', '1.1.1w-0+deb11u2'],
    ['6.12.41-1', '6.12.122-1'],
    ['3.5.4-1~deb13u2', '3.5.4-1'],
    ['1.2.9', '1.2.10'],
    ['1.0a', '1.0+'],
    ['1.0-1-1', '1.0-2-1'],
    ['1.90071992547409920', '1.90071992547409921'],
  ])('%s is older than %s', (older, newer) => {
    expect(compareDebianVersions(older, newer)).toBeLessThan(0)
    expect(compareDebianVersions(newer, older)).toBeGreaterThan(0)
  })

  it.each([
    ['1.0-1', '1.0-1'],
    ['1.0', '1.0-0'],
    ['0:1.0', '1.0'],
    ['1.001', '1.1'],
  ])('%s equals %s', (a, b) => {
    expect(compareDebianVersions(a, b)).toBe(0)
  })
})
