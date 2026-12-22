import { createHash } from 'crypto'
import type { PrismaClient } from '@prisma/client'

/**
 * Stable key that recognises the same finding across reports, stored in
 * SecurityEvent.fingerprint and looked up via the index (machineId, fingerprint).
 */

// B-tree entries are limited to about 2700 bytes, so long keys are hashed.
const MAX_LENGTH = 400
const LOOKUP_CHUNK = 1000

export function normalizeFingerprint(raw: string): string {
  if (raw.length <= MAX_LENGTH) return raw
  return `sha256:${createHash('sha256').update(raw).digest('hex')}`
}

export function eventFingerprint(type: string, key: string): string {
  return normalizeFingerprint(`${type}:${key}`)
}

export interface KnownEvent {
  id: string
  type: string
  status: string
  severity: string
  message: string
  updatedAt: Date
  resolvedBy: string | null
}

/** Newest event per fingerprint. */
export async function findEventsByFingerprint(
  prisma: PrismaClient,
  machineId: string,
  fingerprints: Iterable<string>,
): Promise<Map<string, KnownEvent>> {
  const wanted = [...new Set(fingerprints)]
  const found = new Map<string, KnownEvent>()
  for (let i = 0; i < wanted.length; i += LOOKUP_CHUNK) {
    const rows = await prisma.securityEvent.findMany({
      where: {
        machineId,
        fingerprint: { in: wanted.slice(i, i + LOOKUP_CHUNK) },
      },
      select: {
        id: true, type: true, status: true, severity: true, message: true, updatedAt: true, resolvedBy: true, fingerprint: true,
      },
      orderBy: { createdAt: 'desc' },
    })
    for (const { fingerprint, ...event } of rows) {
      if (fingerprint && !found.has(fingerprint)) found.set(fingerprint, event)
    }
  }
  return found
}
