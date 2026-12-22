/**
 * Slows down password guessing. Relative imports only; state on globalThis
 * (see session-state.ts), lost on restart.
 *
 * Three counters per attempt:
 *  - address + account: 5 tries, then growing waits up to 15 minutes
 *  - account, over all addresses: stops distributed guessing. Addresses the
 *    account has logged in from before are exempt, so nobody can lock out the
 *    real user from elsewhere.
 *  - address, over all accounts: stops trying many names
 */

interface Bucket {
  failures: number
  blockedUntil: number
  lastAt: number
}

interface Policy {
  free: number
  baseMs: number
  maxMs: number
}

const POLICIES = {
  pair: { free: 5, baseMs: 30_000, maxMs: 15 * 60_000 },
  account: { free: 25, baseMs: 30_000, maxMs: 5 * 60_000 },
  address: { free: 50, baseMs: 30_000, maxMs: 5 * 60_000 },
} satisfies Record<string, Policy>

type Scope = keyof typeof POLICIES

const FORGET_MS = 60 * 60_000
const MAX_BUCKETS = 10_000

interface ThrottleStore {
  buckets: Map<string, Bucket>
  knownPairs: Set<string>
}

const globalStore = globalThis as unknown as { __cs_login_throttle?: ThrottleStore }
const store: ThrottleStore = (globalStore.__cs_login_throttle ??= { buckets: new Map(), knownPairs: new Set() })

function names(ip: string, account: string) {
  const acc = account.trim().toLowerCase().slice(0, 100)
  return { pair: `pair|${ip}|${acc}`, account: `account|${acc}`, address: `address|${ip}` }
}

function prune(now: number): void {
  if (store.buckets.size < MAX_BUCKETS) return
  for (const [key, b] of store.buckets) if (now - b.lastAt > FORGET_MS) store.buckets.delete(key)
  // Still full: drop the oldest entries (Map keeps insertion order)
  for (const key of store.buckets.keys()) {
    if (store.buckets.size < MAX_BUCKETS) break
    store.buckets.delete(key)
  }
}

export interface AttemptResult {
  allowed: boolean
  retryAfterSeconds: number
}

/**
 * Call before checking a password. Counts the attempt as failed right away, so
 * parallel requests cannot slip through; `recordSuccess` takes it back.
 * Blocked attempts are not counted and must not check the password.
 */
export function beginAttempt(ip: string, account: string, now: number = Date.now()): AttemptResult {
  const key = names(ip, account)
  const scopes: Scope[] = store.knownPairs.has(key.pair) ? ['pair', 'address'] : ['pair', 'account', 'address']

  let blockedUntil = 0
  for (const scope of scopes) blockedUntil = Math.max(blockedUntil, store.buckets.get(key[scope])?.blockedUntil ?? 0)
  if (blockedUntil > now) return { allowed: false, retryAfterSeconds: Math.ceil((blockedUntil - now) / 1000) }

  prune(now)
  for (const scope of scopes) {
    const policy = POLICIES[scope]
    const old = store.buckets.get(key[scope])
    const failures = (old && now - old.lastAt <= FORGET_MS ? old.failures : 0) + 1
    const over = failures - policy.free
    store.buckets.set(key[scope], {
      failures,
      lastAt: now,
      blockedUntil: over >= 0 ? now + Math.min(policy.maxMs, policy.baseMs * 2 ** Math.min(over, 20)) : 0,
    })
  }
  return { allowed: true, retryAfterSeconds: 0 }
}

export function recordSuccess(ip: string, account: string): void {
  const key = names(ip, account)
  store.buckets.delete(key.pair)
  store.buckets.delete(key.account)
  const address = store.buckets.get(key.address)
  if (address) {
    address.failures = Math.max(0, address.failures - 1)
    address.blockedUntil = 0
  }
  if (store.knownPairs.size >= MAX_BUCKETS) store.knownPairs.clear()
  store.knownPairs.add(key.pair)
}

/** Tests only. */
export function resetThrottle(): void {
  store.buckets.clear()
  store.knownPairs.clear()
}
