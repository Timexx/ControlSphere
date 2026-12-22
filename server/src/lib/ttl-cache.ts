export function createTtlCache<T>(ttlMs: number, maxEntries = 50) {
  const entries = new Map<string, { value: Promise<T>; expiresAt: number }>()

  function get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = entries.get(key)
    if (hit && hit.expiresAt > Date.now()) return hit.value

    // Infinity while loading, so concurrent callers share the pending load
    const entry = { expiresAt: Infinity } as { value: Promise<T>; expiresAt: number }
    entry.value = Promise.resolve()
      .then(load)
      .then(
        (value) => {
          entry.expiresAt = Date.now() + ttlMs
          return value
        },
        (error) => {
          if (entries.get(key) === entry) entries.delete(key)
          throw error
        }
      )

    // Re-insert so that Map order reflects the age of the entry
    entries.delete(key)
    entries.set(key, entry)
    while (entries.size > maxEntries) {
      entries.delete(entries.keys().next().value as string)
    }
    return entry.value
  }

  return { get, clear: () => entries.clear() }
}
