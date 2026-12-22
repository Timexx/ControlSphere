import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), session: vi.fn(), hasStepUp: vi.fn(), check: vi.fn(), audit: vi.fn(), spawn: vi.fn(), exists: vi.fn(),
}))

vi.mock('@/lib/route-guards', () => ({ guardRole: mocks.guard }))
vi.mock('@/lib/auth', () => ({ getSession: mocks.session }))
vi.mock('@/lib/session-state', () => ({ hasStepUp: mocks.hasStepUp, STEP_UP_REQUIRED: 'step_up_required' }))
vi.mock('@/lib/update-checker', () => ({ updateChecker: { checkForUpdates: mocks.check, cleanOldLogs: vi.fn() } }))
vi.mock('@/lib/audit', () => ({ createAuditEntry: mocks.audit }))
vi.mock('child_process', () => ({ default: { spawn: mocks.spawn }, spawn: mocks.spawn }))
// No script: a request that passes all checks ends with 404 here and never starts anything
vi.mock('fs', () => ({ default: { existsSync: mocks.exists }, existsSync: mocks.exists }))

import { POST } from '../admin/server-update/execute/route'

const call = (body: unknown = {}) =>
  POST(new NextRequest('http://localhost/api/admin/server-update/execute', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.guard.mockResolvedValue({ ok: true, user: { id: 'u1', username: 'admin' } })
  mocks.session.mockResolvedValue({ sid: 's1' })
  mocks.hasStepUp.mockReturnValue(true)
  mocks.check.mockResolvedValue({ available: true })
  mocks.exists.mockReturnValue(false)
})

describe('POST /api/admin/server-update/execute', () => {
  it('is only for admins', async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(mocks.hasStepUp).not.toHaveBeenCalled()
  })

  it('needs a fresh password', async () => {
    mocks.hasStepUp.mockReturnValue(false)
    const res = await call({ discardLocal: true })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'step_up_required' })
    expect(mocks.hasStepUp).toHaveBeenCalledWith('u1', 's1')
    expect(mocks.check).not.toHaveBeenCalled()
  })

  it.each([
    [{ unpublished: true }, 'unpublished'],
    [{ failed: true }, 'check_failed'],
  ])('does not silently discard local commits: %o', async (state, code) => {
    mocks.check.mockResolvedValue(state)
    for (const body of [{}, { discardLocal: 'true' }, null]) {
      const res = await call(body)
      expect(res.status).toBe(409)
      expect(await res.json()).toMatchObject({ code })
    }
    expect(mocks.check).toHaveBeenCalledWith(true)
    expect((await call({ discardLocal: true })).status).toBe(404)
  })

  it('goes on with a published version', async () => {
    expect((await call()).status).toBe(404)
    expect(mocks.spawn).not.toHaveBeenCalled()
  })
})
