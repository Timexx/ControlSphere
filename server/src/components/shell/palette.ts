export interface Searchable {
  title: string
  subtitle: string
}

/** Every typed word must occur; entries that match by their name alone come first. */
export function filterEntries<T extends Searchable>(entries: T[], query: string, limit = 8): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const byName: T[] = []
  const bySubtitle: T[] = []
  for (const entry of entries) {
    const title = entry.title.toLowerCase()
    const all = `${title} ${entry.subtitle.toLowerCase()}`
    if (!words.every((word) => all.includes(word))) continue
    if (words.every((word) => title.includes(word))) byName.push(entry)
    else bySubtitle.push(entry)
  }
  return [...byName, ...bySubtitle].slice(0, limit)
}
