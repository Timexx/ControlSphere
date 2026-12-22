import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), session: vi.fn(), hasStepUp: vi.fn(), check: vi.fn(), audit: vi.fn(),
  exists: vi.fn(), write: vi.fn(), remove: vi.fn(),
}))

vi.mock('@/lib/route-guards', () => ({ guardRole: mocks.guard }))
vi.mock('@/lib/auth', () => ({ getSession: mocks.session }))
vi.mock('@/lib/session-state', () => ({ hasStepUp: mocks.hasStepUp, STEP_UP_REQUIRED: 'step_up_required' }))
vi.mock('@/lib/update-checker', () => ({ updateChecker: { installDir: '/srv/cs', checkForUpdates: mocks.check } }))
vi.mock('@/lib/audit', () => ({ createAuditEntry: mocks.audit }))
vi.mock('fs', () => {
  const fs = { existsSync: mocks.exists, writeFileSync: mocks.write, rmSync: mocks.remove }
  return { default: fs, ...fs }
})

import { POST } from '../admin/server-update/execute/route'

const REQUEST = '/srv/cs/logs/update-request'
const SCRIPT = '/srv/cs/update-system.sh'
const UNIT = '/etc/systemd/system/controlsphere-update.path'
let files: Set<string>

const post = async () => {
  const answer = POST()
  await vi.advanceTimersByTimeAsync(11_000)
  return answer
}
const refusal = async (status: number, code: string) => {
  const res = await post()
  expect(res.status).toBe(status)
  const body = await res.json()
  expect(body.code).toBe(code)
  return body
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
  files = new Set([SCRIPT, UNIT])
  mocks.exists.mockImplementation((file: string) => files.has(file))
  mocks.write.mockImplementation((file: string) => void files.add(file))
  mocks.remove.mockImplementation((file: string) => void files.delete(file))
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1', username: 'admin' } })
  mocks.session.mockResolvedValue({ sid: 's1' })
  mocks.hasStepUp.mockReturnValue(true)
  mocks.check.mockResolvedValue({ available: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('POST /api/admin/server-update/execute', () => {
  it('is only for admins', async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) })
    expect((await post()).status).toBe(403)
    expect(mocks.hasStepUp).not.toHaveBeenCalled()
  })

  it('needs a fresh password', async () => {
    mocks.hasStepUp.mockReturnValue(false)
    await refusal(403, 'step_up_required')
    expect(mocks.hasStepUp).toHaveBeenCalledWith('u1', 's1')
    expect(mocks.check).not.toHaveBeenCalled()
  })

  it.each([
    [{ unpublished: true }, 'unpublished'],
    [{ failed: true }, 'check_failed'],
  ])('does not start if GitHub does not know the version: %o', async (state, code) => {
    mocks.check.mockResolvedValue(state)
    await refusal(409, code)
    expect(mocks.check).toHaveBeenCalledWith(true)
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('says what is missing on the server', async () => {
    files.delete(UNIT)
    const body = await refusal(409, 'setup_needed')
    expect(body.fixCommand).toBe('sudo bash /srv/cs/scripts/install-service.sh --update-only')
    files.delete(SCRIPT)
    await refusal(404, 'not_supported')
  })

  it('is started when the service has taken the request', async () => {
    mocks.write.mockImplementation((file: string) => {
      files.add(file)
      setTimeout(() => files.delete(file), 1000)
    })
    expect((await post()).status).toBe(202)
    expect(mocks.write).toHaveBeenCalledWith(REQUEST, '')
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'SERVER_UPDATE_STARTED', userId: 'u1' }))
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it('takes a request back that nobody has taken', async () => {
    await refusal(503, 'not_started')
    expect(files.has(REQUEST)).toBe(false)
  })

  it('explains a directory it cannot write to', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.write.mockImplementation(() => { throw new Error('EROFS') })
    const body = await refusal(409, 'read_only')
    expect(body.fixCommand).toBe('sudo bash /srv/cs/scripts/install-service.sh')
  })
})
