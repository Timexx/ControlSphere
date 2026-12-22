import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ConnectionRegistry } from '../ConnectionRegistry'

function fakeSocket(): any {
  return { readyState: 1, send: vi.fn() }
}

describe('ConnectionRegistry audit broadcasts', () => {
  let registry: ConnectionRegistry
  let admin: any
  let user: any
  let viewer: any

  beforeEach(() => {
    registry = new ConnectionRegistry()
    admin = fakeSocket()
    user = fakeSocket()
    viewer = fakeSocket()
    registry.setWebClient(admin, { userId: 'a', role: 'admin', machineAccess: 'all', accessLoadedAt: 0 })
    registry.setWebClient(user, { userId: 'u', role: 'user', machineAccess: new Set(['m1']), accessLoadedAt: 0 })
    registry.setWebClient(viewer, { userId: 'v', role: 'viewer', machineAccess: new Set(['m1']), accessLoadedAt: 0 })
  })

  it.each([
    ['with a machineId', { type: 'audit_log', machineId: 'm1' }],
    ['without a machineId', { type: 'audit_log', machineId: '' }],
  ])('sends audit entries %s to admins only', (_name, event) => {
    registry.broadcastToWebClients(event)
    expect(admin.send).toHaveBeenCalledWith(JSON.stringify(event))
    expect(user.send).not.toHaveBeenCalled()
    expect(viewer.send).not.toHaveBeenCalled()
  })

  it('sends other events without a machine to everyone', () => {
    registry.broadcastToWebClients({ type: 'notification' })
    for (const ws of [admin, user, viewer]) expect(ws.send).toHaveBeenCalledTimes(1)
  })
})
