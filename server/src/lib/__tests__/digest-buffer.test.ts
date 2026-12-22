import { describe, it, expect } from 'vitest'

import { DigestBuffer, DIGEST_BUFFER_LIMIT } from '../digest-buffer'
import type { DigestItem, NotificationEventKey } from '../email-templates'

const item = (event: NotificationEventKey, title: string, machineId = 'm1'): DigestItem =>
  ({ event, title, description: title, machineId, timestamp: new Date() })

const titles = (buffer: DigestBuffer) => buffer.snapshot().items.map((i) => i.title)

describe('DigestBuffer', () => {
  it('keeps only the latest status per machine', () => {
    const buffer = new DigestBuffer()
    buffer.add(item('scanCompleted', 'old'))
    buffer.add(item('scanCompleted', 'other machine', 'm2'))
    buffer.add(item('scanCompleted', 'new'))
    expect(titles(buffer)).toEqual(['other machine', 'new'])
  })

  it('counts identical security events and keeps other events apart', () => {
    const buffer = new DigestBuffer()
    for (let i = 0; i < 3; i++) buffer.add(item('securityEvent', 'failed login'))
    buffer.add(item('userCreated', 'user'))
    buffer.add(item('userCreated', 'user'))
    expect(buffer.size).toBe(3)
    expect(buffer.snapshot().items[0].count).toBe(3)
  })

  it('drops the oldest entry beyond the limit and counts it', () => {
    const buffer = new DigestBuffer()
    for (let i = 0; i <= DIGEST_BUFFER_LIMIT; i++) buffer.add(item('userCreated', `u${i}`))
    expect(buffer.size).toBe(DIGEST_BUFFER_LIMIT)
    expect(buffer.dropped).toBe(1)
    expect(titles(buffer)[0]).toBe('u1')
  })

  it('removes exactly the sent states', () => {
    const buffer = new DigestBuffer()
    buffer.add(item('scanCompleted', 'sent'))
    buffer.add(item('securityEvent', 'failed login'))
    buffer.add(item('userCreated', 'user'))
    const snapshot = buffer.snapshot()

    buffer.add(item('scanCompleted', 'newer'))
    buffer.add(item('securityEvent', 'failed login'))
    buffer.remove(snapshot)

    expect(titles(buffer)).toEqual(['newer', 'failed login'])
    expect(buffer.snapshot().items[1].count).toBe(1)
  })

  it('clears entries and the dropped counter', () => {
    const buffer = new DigestBuffer()
    for (let i = 0; i <= DIGEST_BUFFER_LIMIT; i++) buffer.add(item('userCreated', `u${i}`))
    buffer.clear()
    expect(buffer.size).toBe(0)
    expect(buffer.dropped).toBe(0)
  })
})
