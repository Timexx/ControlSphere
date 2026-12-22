/** Access to api.osv.dev with paging, retries and limited concurrency. */

const API = 'https://api.osv.dev/v1'
const QUERIES_PER_REQUEST = 1000 // limit of the API
const FETCH_CONCURRENCY = 8
const TIMEOUT_MS = 30_000
const ATTEMPTS = 4

export interface OsvQuery {
  ecosystem: string
  name: string
  version: string
}

export interface OsvClientOptions {
  fetch?: typeof fetch
  /** Waiting time before the second attempt; doubled each time */
  retryDelayMs?: number
}

export class OsvClient {
  private readonly fetch: typeof fetch
  private readonly retryDelayMs: number

  constructor(options: OsvClientOptions = {}) {
    this.fetch = options.fetch ?? ((...args) => fetch(...args))
    this.retryDelayMs = options.retryDelayMs ?? 1000
  }

  /** Ids of the matching records and when they were last modified, one map per query. */
  async query(queries: OsvQuery[]): Promise<Array<Map<string, string>>> {
    const results = queries.map(() => new Map<string, string>())
    let open: Array<{ index: number; pageToken?: string }> = queries.map((_, index) => ({ index }))
    while (open.length) {
      const batch = open.slice(0, QUERIES_PER_REQUEST)
      open = open.slice(QUERIES_PER_REQUEST)
      const answer = await this.request('/querybatch', {
        queries: batch.map(({ index, pageToken }) => ({
          package: { name: queries[index].name, ecosystem: queries[index].ecosystem },
          version: queries[index].version,
          ...(pageToken ? { page_token: pageToken } : {}),
        })),
      })
      if (!Array.isArray(answer?.results) || answer.results.length !== batch.length) {
        throw new Error('OSV returned an unexpected answer')
      }
      batch.forEach(({ index }, i) => {
        const result = answer.results[i]
        for (const vuln of result?.vulns ?? []) results[index].set(vuln.id, String(vuln.modified ?? ''))
        if (result?.next_page_token) open.push({ index, pageToken: result.next_page_token })
      })
    }
    return results
  }

  /** Fetches full records; `null` stands for an id OSV does not know. */
  async records(ids: string[], onRecord: (id: string, record: any | null) => Promise<void> | void): Promise<void> {
    let next = 0
    let failed: unknown = null
    const worker = async () => {
      while (next < ids.length && !failed) {
        const id = ids[next++]
        try {
          await onRecord(id, await this.request(`/vulns/${encodeURIComponent(id)}`))
        } catch (error) {
          failed ??= error
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, ids.length) }, worker))
    if (failed) throw failed
  }

  private async request(path: string, body?: unknown): Promise<any | null> {
    let lastError: Error | null = null
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * 2 ** (attempt - 1)))
      let response: Response
      try {
        response = await this.fetch(API + path, {
          ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (response.ok) return await response.json()
      } catch (error) {
        lastError = new Error(`OSV cannot be reached: ${(error as Error).message}`)
        continue
      }
      await response.body?.cancel().catch(() => {})
      if (response.status === 404 && !body) return null
      lastError = new Error(`OSV answered with status ${response.status}`)
      if (response.status !== 429 && response.status < 500) break
    }
    throw lastError!
  }
}
