import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createTtlCache } from '../ttl-cache'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('createTtlCache', () => {
  it('shares one load between concurrent callers', async () => {
    const cache = createTtlCache<number>(1000)
    let resolve!: (value: number) => void
    const load = vi.fn(() => new Promise<number>((r) => { resolve = r }))
    const first = cache.get('a', load)
    const second = cache.get('a', load)
    await Promise.resolve()
    resolve(7)
    expect(await first).toBe(7)
    expect(await second).toBe(7)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('expires, counting from the end of the load', async () => {
    const cache = createTtlCache<number>(1000)
    let calls = 0
    const load = vi.fn(
      () => new Promise<number>((r) => setTimeout(() => r(++calls), 5000))
    )
    const first = cache.get('a', load)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await first).toBe(1)

    await vi.advanceTimersByTimeAsync(999)
    expect(await cache.get('a', load)).toBe(1)

    await vi.advanceTimersByTimeAsync(1)
    const third = cache.get('a', load)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await third).toBe(2)
  })

  it('does not store errors', async () => {
    const cache = createTtlCache<number>(1000)
    await expect(cache.get('a', async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(await cache.get('a', async () => 2)).toBe(2)
  })

  it('evicts the oldest entry and supports clear()', async () => {
    const cache = createTtlCache<string>(1000, 2)
    const load = vi.fn(async (value: string) => value)
    const get = (key: string) => cache.get(key, () => load(key))
    await get('a')
    await get('b')
    await get('c')
    load.mockClear()

    await get('b')
    await get('c')
    expect(load).not.toHaveBeenCalled()
    await get('a')
    expect(load).toHaveBeenCalledTimes(1)

    cache.clear()
    await get('c')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
