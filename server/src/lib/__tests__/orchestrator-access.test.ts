import { beforeEach, describe, expect, it, vi } from 'vitest'

const targets = [{ id: 'm1', status: 'online' }, { id: 'm2', status: 'online' }] as any[]
const createInDb = vi.hoisted(() => vi.fn())
vi.mock('../prisma', () => ({ prisma: { job: { create: createInDb } } }))

import { orchestrator } from '../orchestrator'

describe('orchestrator target authorization', () => {
  beforeEach(() => {
    orchestrator.configure({
      sendCommand: vi.fn(), cancelCommand: vi.fn(), adoptCommand: vi.fn(), isMachineOnline: () => true, broadcast: vi.fn(),
    })
    vi.spyOn(orchestrator, 'resolveTargets').mockResolvedValue(targets)
  })

  it.each([
    ['adhoc', false],
    ['group', false],
    ['dynamic', false],
    ['group', true],
  ])('checks the resolved targets before anything happens (%s, dryRun=%s)', async (targetType, dryRun) => {
    const authorizeTargets = vi.fn().mockRejectedValue(new Error('denied'))
    await expect(orchestrator.createJob({ command: 'id', targetType, dryRun, authorizeTargets })).rejects.toThrow('denied')
    expect(authorizeTargets).toHaveBeenCalledWith(targets)
    expect(createInDb).not.toHaveBeenCalled()
  })
})
