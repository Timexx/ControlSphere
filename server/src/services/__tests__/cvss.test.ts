import { describe, expect, it } from 'vitest'
import { cvss2BaseScore, cvss3BaseScore, severityFromScore, severityOf } from '../cvss'

const CRITICAL = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'

describe('cvss3BaseScore', () => {
  it.each([
    [CRITICAL, 9.8],
    ['CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 8.8],
    ['CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N', 5.5],
    ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10],
    ['CVSS:3.0/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 6.1],
    ['CVSS:3.1/AV:L/AC:L/PR:L/UI:R/S:U/C:L/I:L/A:H', 6.1],
    ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:N/I:N/A:N', 0],
    [`${CRITICAL}/E:P/RL:O/CR:H/MAV:L`, 9.8],
  ])('scores %s as %d', (vector, score) => {
    expect(cvss3BaseScore(vector)).toBe(score)
  })

  it.each([
    '',
    'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H',
    'CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    'CVSS:3.1/AV:constructor/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
  ])('rejects %j', (vector) => {
    expect(cvss3BaseScore(vector)).toBeNull()
  })
})

describe('cvss2BaseScore', () => {
  it.each([
    ['AV:N/AC:L/Au:N/C:P/I:P/A:P', 7.5],
    ['(AV:N/AC:L/Au:N/C:C/I:C/A:C)', 10],
    ['CVSS:2.0/AV:N/AC:L/Au:N/C:N/I:N/A:N', 0],
  ])('scores %s as %d', (vector, score) => {
    expect(cvss2BaseScore(vector)).toBe(score)
  })

  it('rejects incomplete vectors', () => {
    expect(cvss2BaseScore('AV:N/AC:L')).toBeNull()
  })
})

describe('severity', () => {
  it.each([
    [10, 'critical'],
    [9, 'critical'],
    [8.9, 'high'],
    [7, 'high'],
    [4, 'medium'],
    [3.9, 'low'],
    [0, 'low'],
  ])('rates %d as %s', (score, severity) => {
    expect(severityFromScore(score)).toBe(severity)
  })

  it('prefers the highest v3 score over v2', () => {
    expect(severityOf([
      { type: 'CVSS_V2', score: '10.0' },
      { type: 'CVSS_V3', score: 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N' },
      { type: 'CVSS_V3', score: '7.2' },
    ])).toEqual({ severity: 'high', score: 7.2 })
  })

  it('falls back to v2', () => {
    expect(severityOf([
      { type: 'CVSS_V4', score: 'CVSS:4.0/AV:N' },
      { type: 'CVSS_V2', score: 'AV:N/AC:L/Au:N/C:P/I:P/A:P' },
    ])).toEqual({ severity: 'high', score: 7.5 })
  })

  it.each([null, undefined, [], [{ type: 'CVSS_V4', score: 'CVSS:4.0/AV:N' }]])('is unknown for %j', (entries) => {
    expect(severityOf(entries)).toEqual({ severity: 'unknown', score: null })
  })
})
