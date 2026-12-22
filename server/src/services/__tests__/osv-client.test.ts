import { describe, it, expect, vi } from 'vitest'
import { OsvClient } from '../osv-client'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const query = (name: string) => ({ ecosystem: 'Debian:13', name, version: '1' })

function client(answer: (url: string, body: any) => Response | Promise<Response>) {
  const fetch = vi.fn(async (url: any, init: any) => answer(String(url), init?.body ? JSON.parse(init.body) : null))
  return { fetch, osv: new OsvClient({ fetch: fetch as any, retryDelayMs: 1 }) }
}

describe('OsvClient', () => {
  it('follows the pages of single queries', async () => {
    const { osv, fetch } = client((_url, { queries }) =>
      json({
        results: queries.map((q: any) =>
          q.page_token ? { vulns: [{ id: 'B', modified: '2' }] }
          : q.package.name === 'linux' ? { vulns: [{ id: 'A', modified: '1' }], next_page_token: 't' } : {}),
      }))
    const [bash, linux] = await osv.query([query('bash'), query('linux')])
    expect([...bash]).toEqual([])
    expect([...linux]).toEqual([['A', '1'], ['B', '2']])
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('splits long lists', async () => {
    const { osv, fetch } = client((_url, { queries }) => json({ results: queries.map(() => ({})) }))
    expect(await osv.query(Array.from({ length: 1500 }, (_, i) => query(`p${i}`)))).toHaveLength(1500)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('repeats a request after an overload, but not after a refusal', async () => {
    let calls = 0
    const busy = client(() => (++calls < 3 ? json({}, calls === 1 ? 429 : 503) : json({ results: [{}] })))
    await busy.osv.query([query('a')])
    expect(calls).toBe(3)
    const wrong = client(() => json({}, 400))
    await expect(wrong.osv.query([query('a')])).rejects.toThrow('status 400')
    expect(wrong.fetch).toHaveBeenCalledTimes(1)
  })

  it('fails instead of returning half an answer', async () => {
    const offline = client(() => Promise.reject(new Error('no route')))
    await expect(offline.osv.query([query('a')])).rejects.toThrow('cannot be reached')
    const short = client(() => json({ results: [] }))
    await expect(short.osv.query([query('a')])).rejects.toThrow('unexpected answer')
  })

  it('fetches records and knows unknown ones', async () => {
    const { osv } = client((url) => (url.endsWith('/A') ? json({ id: 'A' }) : json({}, 404)))
    const got = new Map<string, unknown>()
    await osv.records(['A', 'B'], (id, record) => void got.set(id, record))
    expect([...got].sort()).toEqual([['A', { id: 'A' }], ['B', null]])
  })
})
