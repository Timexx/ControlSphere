type ScanProgress = {
  progress: number
  phase: string
  etaSeconds: number | null
  startedAt: string
  updatedAt: string
}

// A scan that reports nothing for so long has died. The slowest step is a refresh
// of the package lists, which is ended after 5 minutes.
export const SCAN_PROGRESS_TTL_MS = 15 * 60 * 1000

const globalStore = globalThis as typeof globalThis & { __scanProgress?: Map<string, ScanProgress> }

if (!globalStore.__scanProgress) {
  globalStore.__scanProgress = new Map()
}

const store = globalStore.__scanProgress

export function setScanProgress(machineId: string, data: Omit<ScanProgress, 'updatedAt'>) {
  store.set(machineId, {
    ...data,
    updatedAt: new Date().toISOString()
  })
}

export function clearScanProgress(machineId: string) {
  store.delete(machineId)
}

export function getScanProgress(machineId: string): ScanProgress | null {
  const value = store.get(machineId)
  if (!value) return null

  // Expire old progress entries
  const updated = new Date(value.updatedAt).getTime()
  if (Date.now() - updated > SCAN_PROGRESS_TTL_MS) {
    store.delete(machineId)
    return null
  }
  return value
}
