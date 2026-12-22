/**
 * Bounded buffer for notification digest entries. Entries are condensed on
 * insert so that recurring events cannot grow the buffer without limit.
 */

import type { DigestItem, NotificationEventKey } from './email-templates'

export const DIGEST_BUFFER_LIMIT = 500

// Only the latest state per machine is meaningful for these
const LATEST_PER_MACHINE = new Set<NotificationEventKey>([
  'machineUpdatesAvailable',
  'scanCompleted',
  'agentOffline',
  'serverUpdateAvailable',
])

// Identical repetitions of these are counted instead of listed
const COUNTED = new Set<NotificationEventKey>(['securityEvent', 'integrityViolation'])

interface Entry {
  key: string | null
  /** Shared by all states of one counted entry */
  lineage: symbol
  item: DigestItem
}

export interface DigestSnapshot {
  items: DigestItem[]
  dropped: number
  entries: readonly Entry[]
}

function keyFor(item: DigestItem): string | null {
  const machine = item.machineId ?? '_global'
  if (LATEST_PER_MACHINE.has(item.event)) return JSON.stringify([item.event, machine])
  if (COUNTED.has(item.event)) return JSON.stringify([item.event, machine, item.title])
  return null
}

export class DigestBuffer {
  private entries: Entry[] = []
  /** Entries discarded because the buffer was full */
  dropped = 0

  get size(): number {
    return this.entries.length
  }

  add(item: DigestItem): void {
    const key = keyFor(item)
    const index = key === null ? -1 : this.entries.findIndex(e => e.key === key)
    let entry: Entry = { key, lineage: Symbol(), item }

    if (index >= 0) {
      const [previous] = this.entries.splice(index, 1)
      if (COUNTED.has(item.event)) {
        const count = (previous.item.count ?? 1) + (item.count ?? 1)
        entry = { key, lineage: previous.lineage, item: { ...item, count } }
      }
    }

    this.entries.push(entry)
    if (this.entries.length > DIGEST_BUFFER_LIMIT) {
      this.entries.shift()
      this.dropped++
    }
  }

  snapshot(): DigestSnapshot {
    const entries = [...this.entries]
    return { entries, items: entries.map(e => e.item), dropped: this.dropped }
  }

  /** Removes exactly what was sent; anything that arrived in the meantime stays. */
  remove(snapshot: DigestSnapshot): void {
    for (const sent of snapshot.entries) {
      const index = this.entries.findIndex(e => e.lineage === sent.lineage)
      if (index < 0) continue
      const current = this.entries[index]
      if (current === sent) {
        this.entries.splice(index, 1)
      } else {
        const count = (current.item.count ?? 1) - (sent.item.count ?? 1)
        this.entries[index] = { ...current, item: { ...current.item, count } }
      }
    }
    this.dropped = Math.max(0, this.dropped - snapshot.dropped)
  }

  clear(): void {
    this.entries = []
    this.dropped = 0
  }
}
