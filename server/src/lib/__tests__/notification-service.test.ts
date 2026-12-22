import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** The logo is the only image a mail may contain. */
const images = (html: string) => html.split(/<img/i).slice(1).map((rest) => /^[^>]*?src="?([^"\s>]*)/.exec(rest)?.[1])

const mocks = vi.hoisted(() => {
  const state = { config: {} as any, language: 'en' }
  const prisma = {
    notificationConfig: { findUnique: async () => state.config },
    serverConfig: { findUnique: async () => ({ serverUrl: 'http://cs.local' }) },
    user: { findFirst: async () => ({ language: state.language }) },
    machine: { findUnique: async ({ where }: any) => ({ hostname: `host-${where.id}` }) },
  }
  return { state, prisma, sendEmail: vi.fn() }
})

vi.mock('../prisma', () => ({ prisma: mocks.prisma }))
vi.mock('../email', () => ({ sendEmail: mocks.sendEmail }))
vi.mock('../realtime-events', async () => {
  const { EventEmitter } = await import('events')
  return { realtimeEvents: new EventEmitter() }
})

const HOUR = 3_600_000
let service: typeof import('../notification-service').notificationService
let bus: { emit(event: string, data: unknown): boolean }

const flush = () => vi.advanceTimersByTimeAsync(0)

async function emit(event: string, data: unknown) {
  bus.emit(event, data)
  await flush()
}

/** The digest is due one hour after the start of each test. */
const runDigest = () => vi.advanceTimersByTimeAsync(HOUR)

async function start(config: Record<string, unknown> = {}, modes: Record<string, string> = {}) {
  Object.assign(mocks.state.config, config, { eventSettings: JSON.stringify(modes) })
  service.initialize()
  await flush()
}

const buffered = () => service.getDiagnostics().digestBufferSize
const mail = (index = 0) => mocks.sendEmail.mock.calls[index][1]

const offline = (id: string) => emit('machine_offline', { machineId: id, hostname: id })
const registered = (id: string) => emit('agent_registered', { machineId: id, hostname: id })
const scan = (updates: number, securityUpdates = 0) =>
  emit('scan_completed', { machineId: 'm1', summary: { total: 10, updates, securityUpdates } })

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 0, 5, 8, 0))
  vi.resetModules()
  const g = globalThis as any
  delete g.__notifDigestBuffer
  delete g.__notifDigestTimer
  delete g.__notifHandlers
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})

  mocks.sendEmail.mockReset().mockResolvedValue(undefined)
  mocks.state.language = 'en'
  mocks.state.config = {
    enabled: true, smtpHost: 'smtp', smtpPort: 25, smtpFromEmail: 'cs@example.com', smtpFromName: 'CS',
    recipientEmails: 'admin@example.com', digestEnabled: true, digestHour: 9, digestMinute: 0,
    digestDays: '0,1,2,3,4,5,6',
  }
  service = (await import('../notification-service')).notificationService
  bus = (await import('../realtime-events')).realtimeEvents as any
})

afterEach(() => {
  service.shutdown()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('digest', () => {
  it('leaves nothing behind after sending condensed entries', async () => {
    await start()
    await offline('m1')
    await offline('m1')
    await offline('m1')
    await offline('m2')
    await runDigest()
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1)
    expect(buffered()).toBe(0)
  })

  it('keeps an event that arrives while the digest is being sent', async () => {
    let finish = () => {}
    mocks.sendEmail.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
    await start()
    await offline('m1')
    await runDigest()
    await offline('m2')
    finish()
    await flush()
    expect(service.getDiagnostics().digestBufferEvents).toEqual(['agentOffline: Agent Went Offline: m2'])
  })

  it('keeps everything if sending fails', async () => {
    mocks.sendEmail.mockRejectedValue(new Error('smtp down'))
    await start()
    await offline('m1')
    await offline('m2')
    await runDigest()
    expect(buffered()).toBe(2)
  })

  it('collects nothing while disabled and empties the buffer when turned off', async () => {
    await start()
    await offline('m1')
    mocks.state.config.digestEnabled = false
    service.rescheduleDigest()
    await flush()
    expect(buffered()).toBe(0)
    await offline('m2')
    expect(buffered()).toBe(0)
  })

  it('counts repeated security events', async () => {
    await start({}, { securityEvent: 'digest' })
    const event = { machineId: 'm1', event: { type: 'auth', severity: 'high', message: 'bad login' } }
    await emit('security_event', event)
    await emit('security_event', event)
    expect(buffered()).toBe(1)
    await runDigest()
    expect(mail().text).toContain('(2×)')
  })
})

describe('rate limit', () => {
  it('moves surplus mails into the digest', async () => {
    await start()
    for (let i = 0; i < 12; i++) await registered(`m${i}`)
    expect(mocks.sendEmail).toHaveBeenCalledTimes(10)
    expect(buffered()).toBe(2)
  })

  it('discards surplus mails and warns once if the digest is off', async () => {
    await start({ digestEnabled: false })
    for (let i = 0; i < 13; i++) await registered(`m${i}`)
    expect(mocks.sendEmail).toHaveBeenCalledTimes(10)
    expect(buffered()).toBe(0)
    expect(console.warn).toHaveBeenCalledTimes(1)
  })
})

describe('bulk jobs', () => {
  const job = { jobId: 'j1', name: 'apt upgrade', total: 3, succeeded: 2, failed: 1 }
  const modes = { bulkJobCompleted: 'immediate' }

  it('says nothing when a job is only created', async () => {
    await start({}, modes)
    await emit('audit_log', { log: { action: 'BULK_JOB_CREATED', details: '{"command":"secret"}' } })
    expect(buffered()).toBe(0)
    expect(mocks.sendEmail).not.toHaveBeenCalled()
  })

  it.each([
    ['SUCCESS', { succeeded: 3, failed: 0 }, 'Successful on 3 of 3 machines'],
    ['FAILED', {}, 'failed on 1 machine'],
    ['ABORTED', {}, 'was aborted'],
  ])('reports the result %s', async (status, counts, expected) => {
    await start({}, modes)
    await emit('job_finished', { ...job, ...counts, status })
    expect(mail().text).toContain(expected)
  })

  it.each(['FAILED', 'ABORTED'])('sends a %s job at once although jobs are collected', async (status) => {
    await start()
    await emit('job_finished', { ...job, status })
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1)
    expect(mail().text).toContain('because a job failed')
    expect(buffered()).toBe(0)
  })

  it('sends a failed job at once without a report schedule', async () => {
    await start({ digestEnabled: false })
    await emit('job_finished', { ...job, status: 'FAILED' })
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1)
  })

  it('keeps a successful job for the report', async () => {
    await start()
    await emit('job_finished', { ...job, succeeded: 3, failed: 0, status: 'SUCCESS' })
    expect(mocks.sendEmail).not.toHaveBeenCalled()
    expect(buffered()).toBe(1)
  })

  it('stays silent when switched off', async () => {
    await start({}, { bulkJobCompleted: 'off' })
    await emit('job_finished', { ...job, status: 'FAILED' })
    expect(mocks.sendEmail).not.toHaveBeenCalled()
    expect(buffered()).toBe(0)
  })

  it('applies the rate limit to failed jobs', async () => {
    await start()
    for (let i = 0; i < 12; i++) await emit('job_finished', { ...job, jobId: `j${i}`, status: 'FAILED' })
    expect(mocks.sendEmail).toHaveBeenCalledTimes(10)
    expect(buffered()).toBe(2)
  })
})

describe('vulnerabilities', () => {
  const found = (critical: number, high: number) => ({
    machineId: 'm1', critical, high,
    items: Array.from({ length: critical + high }, (_, i) => ({
      cveId: `CVE-2026-${1000 + i}`, severity: i < critical ? 'critical' : 'high',
      packageName: 'openssl', fixedVersion: '3.0.2',
    })),
  })

  it('reports critical findings with at most ten lines', async () => {
    await start()
    await emit('vulnerabilities_found', found(2, 10))
    expect(mail().subject).toBe('host-m1: 2 new critical vulnerabilities')
    expect(mail().text).toContain('- CVE-2026-1000  critical\n  openssl · fixed in 3.0.2')
    expect(mail().text).toContain('Showing 10 of 12.')
    expect(mail().text).not.toContain('CVE-2026-1010')
  })

  it('uses highCve without critical findings', async () => {
    await start({}, { highCve: 'immediate' })
    await emit('vulnerabilities_found', found(0, 1))
    expect(mail().eventKey).toBe('highCve')
  })

  it('is not derived from scan summaries', async () => {
    await start({}, { criticalCve: 'immediate' })
    await emit('scan_completed', { machineId: 'm1', summary: { criticalCount: 5 } })
    expect(mocks.sendEmail).not.toHaveBeenCalled()
  })
})

describe('pending updates', () => {
  it('are reported only when their number changes', async () => {
    await start({}, { scanCompleted: 'off' })
    const reported = async () => {
      const events = service.getDiagnostics().digestBufferEvents
      await runDigest()
      await vi.advanceTimersByTimeAsync(23 * HOUR)
      return events
    }

    await scan(2, 1)
    expect(await reported()).toEqual(['machineUpdatesAvailable: 3 Updates Available: host-m1'])
    await scan(2, 1)
    expect(await reported()).toEqual([])
    await scan(0)
    await scan(2, 1)
    expect(await reported()).toHaveLength(1)
  })
})

describe('language and escaping', () => {
  it('writes German mails for a German admin', async () => {
    mocks.state.language = 'de'
    await start()
    await registered('m1')
    expect(mail().subject).toBe('Neuer Agent registriert: m1')
    expect(mail().text).toContain('m1 ist neu dabei.')
  })

  it('writes a German digest', async () => {
    mocks.state.language = 'de'
    await start()
    await offline('m1')
    await runDigest()
    expect(mail().subject).toBe('1 Ereignis seit dem letzten Bericht')
    expect(mail().text).toContain('SEIT DEM LETZTEN BERICHT\n- Agent offline: m1')
  })

  it('writes English mails otherwise', async () => {
    mocks.state.language = 'fr'
    await start()
    await registered('m1')
    expect(mail().subject).toBe('New Agent Registered: m1')
  })

  it('escapes HTML from agents', async () => {
    await start()
    await emit('security_event', {
      machineId: 'm1', event: { type: '<i>', severity: 'high', message: '<img src=x>' },
    })
    expect(images(mail().html)).toEqual(['cid:logo@controlsphere'])
    expect(mail().html).not.toContain('<i>')
    expect(mail().html).toContain('&lt;img src=x&gt;')
  })
})
