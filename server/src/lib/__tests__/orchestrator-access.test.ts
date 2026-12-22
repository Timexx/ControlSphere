import Module from 'module'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// orchestrator.js is CommonJS and require()s ./prisma, which vi.mock cannot reach
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown }
const originalLoad = loader._load

const targets = [{ id: 'm1', status: 'online' }, { id: 'm2', status: 'online' }]
const createInDb = vi.fn()
let orchestrator: any

beforeAll(async () => {
  loader._load = function (request, ...rest) {
    if (request === './prisma') return { prisma: { job: { create: createInDb } } }
    return originalLoad.call(this, request, ...rest)
  }
  orchestrator = (await import('../orchestrator')).orchestrator
})

afterAll(() => {
  loader._load = originalLoad
})

describe('orchestrator target authorization', () => {
  beforeEach(() => {
    orchestrator.configure({ sendCommand: vi.fn(), isMachineOnline: () => true })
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
