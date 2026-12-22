/** Version comparison as implemented by dpkg (lib/dpkg/version.c). */

const isDigit = (c: string) => c >= '0' && c <= '9'

// "~" sorts before everything, even the end; letters sort before other characters.
function order(c: string): number {
  if (c === '' || isDigit(c)) return 0
  if (/[A-Za-z]/.test(c)) return c.charCodeAt(0)
  if (c === '~') return -1
  return c.charCodeAt(0) + 256
}

function comparePart(a: string, b: string): number {
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    while ((i < a.length && !isDigit(a.charAt(i))) || (j < b.length && !isDigit(b.charAt(j)))) {
      const diff = order(a.charAt(i++)) - order(b.charAt(j++))
      if (diff) return Math.sign(diff)
    }
    // Digit runs are compared digit by digit, so their length is unlimited.
    while (a.charAt(i) === '0') i++
    while (b.charAt(j) === '0') j++
    let firstDiff = 0
    while (isDigit(a.charAt(i)) && isDigit(b.charAt(j))) {
      firstDiff = firstDiff || a.charCodeAt(i) - b.charCodeAt(j)
      i++
      j++
    }
    if (isDigit(a.charAt(i))) return 1
    if (isDigit(b.charAt(j))) return -1
    if (firstDiff) return Math.sign(firstDiff)
  }
  return 0
}

function split(version: string): [epoch: string, upstream: string, revision: string] {
  const [, epoch = '', rest] = /^(?:(\d+):)?([\s\S]*)$/.exec(version.trim())!
  const dash = rest.lastIndexOf('-')
  return dash < 0 ? [epoch, rest, ''] : [epoch, rest.slice(0, dash), rest.slice(dash + 1)]
}

/** Negative if a is older than b, positive if newer, 0 if equal. */
export function compareDebianVersions(a: string, b: string): number {
  const left = split(a)
  const right = split(b)
  return comparePart(left[0], right[0]) || comparePart(left[1], right[1]) || comparePart(left[2], right[2])
}
