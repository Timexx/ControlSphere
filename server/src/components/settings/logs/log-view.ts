export type LogFile = { name: string; size: number; modifiedAt: string }

export const MAX_LINES = 2000
const MAX_LINE_LENGTH = 4000

export function splitLines(content: string): string[] {
  const lines = content.split(/\r?\n/)
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

export function filterLines(lines: string[], filter: string): string[] {
  if (!filter) return lines
  const needle = filter.toLowerCase()
  return lines.filter((line) => line.toLowerCase().includes(needle))
}

/** The end of a log is the newest part, so that is what stays. */
export function visibleText(lines: string[], max = MAX_LINES): string {
  return lines
    .slice(-max)
    .map((line) => (line.length > MAX_LINE_LENGTH ? `${line.slice(0, MAX_LINE_LENGTH)} …` : line))
    .join('\n')
}
