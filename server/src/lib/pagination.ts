function parsePositiveInt(raw: string | null, def: number, max: number): number | null {
  if (raw === null) return def
  if (!/^\d+$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 && value <= max ? value : null
}

export function parseLimit(raw: string | null, def: number, max: number): number | null {
  return parsePositiveInt(raw, def, max)
}

export function parsePage(raw: string | null, def: number): number | null {
  return parsePositiveInt(raw, def, 1_000_000)
}

export function splitList(raw: string | null): string[] {
  return raw === null ? [] : raw.split(',').map((v) => v.trim()).filter(Boolean)
}

/** Parses "a,b" against an allow-list; [] if the parameter is absent, null if any value is invalid. */
export function parseEnumList<T extends string>(raw: string | null, allowed: readonly T[]): T[] | null {
  if (raw === null) return []
  const values = splitList(raw)
  const isAllowed = (v: string): v is T => (allowed as readonly string[]).includes(v)
  return values.length > 0 && values.every(isAllowed) ? (values as T[]) : null
}

/** Prisma passes LIKE wildcards through in startsWith/contains. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&')
}
