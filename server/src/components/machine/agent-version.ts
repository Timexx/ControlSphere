/** Whether the agent of a machine is behind the build the server offers. */
export function isAgentOutdated(current: string | null | undefined, latest: string | null | undefined): boolean {
  if (!current || !latest || current === latest) return false
  const a = current.replace(/^v/, '').split(/[.\-+_]/)
  const b = latest.replace(/^v/, '').split(/[.\-+_]/)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const left = a[i] ?? '0'
    const right = b[i] ?? '0'
    if (left === right) continue
    // Versions without an order (commit ids) count as outdated, as the server would replace them
    if (!/^\d+$/.test(left) || !/^\d+$/.test(right)) return true
    return Number(left) < Number(right)
  }
  return false
}
