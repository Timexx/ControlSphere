export interface Day<T> {
  /** Local calendar day, yyyy-mm-dd */
  key: string
  date: Date
  entries: T[]
}

export function dayKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** Keeps the order of the entries, which the server sends newest first. */
export function groupByDay<T extends { createdAt: string }>(entries: T[]): Day<T>[] {
  const days = new Map<string, Day<T>>()
  for (const entry of entries) {
    const date = new Date(entry.createdAt)
    const key = dayKey(date)
    const day = days.get(key)
    if (day) day.entries.push(entry)
    else days.set(key, { key, date, entries: [entry] })
  }
  return Array.from(days.values())
}

export function relativeDay(date: Date, now: Date): 'today' | 'yesterday' | null {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKey(date) === dayKey(now)) return 'today'
  return dayKey(date) === dayKey(yesterday) ? 'yesterday' : null
}
