import { describe, expect, it } from 'vitest'
import { DEFAULT_DOCK, fitDock, isCramped, parseDock } from '../dock'

describe('parseDock', () => {
  it('reads the stored choice', () => {
    const stored = { dock: 'right', back: 'right', height: 400, width: 700 }
    expect(parseDock(JSON.stringify(stored))).toEqual(stored)
  })

  it.each([null, '', '{', 'null', '[]', '{"dock":"left","height":"x","width":-5}'])('falls back for %s', (raw) => {
    expect(parseDock(raw)).toEqual(DEFAULT_DOCK)
  })
})

describe('fitDock', () => {
  const settings = { ...DEFAULT_DOCK, dock: 'right' as const, height: 900, width: 2000 }

  it('leaves room for the app', () => {
    expect(fitDock(settings, { width: 1440, height: 900 })).toMatchObject({ dock: 'right', height: 740, width: 920 })
  })

  it('docks at the bottom where both do not fit side by side', () => {
    expect(fitDock(settings, { width: 768, height: 1024 }).dock).toBe('bottom')
  })

  it('never gets larger than a very small window', () => {
    expect(fitDock(settings, { width: 375, height: 170 }).height).toBeLessThanOrEqual(170)
  })
})

describe('isCramped', () => {
  it('counts only a terminal beside the page', () => {
    expect(isCramped({ ...DEFAULT_DOCK, dock: 'right' }, 1440)).toBe(true)
    expect(isCramped({ ...DEFAULT_DOCK, dock: 'right' }, 1920)).toBe(false)
    expect(isCramped({ ...DEFAULT_DOCK, dock: 'bottom' }, 1100)).toBe(false)
  })
})
