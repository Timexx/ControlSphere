/** A cell that a spreadsheet would read as a formula gets a leading apostrophe. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

/** With a byte order mark, so that Excel reads UTF-8. */
export function toCsv(rows: string[][]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export function csvFileName(hostname: string, date: Date): string {
  const host = hostname.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60)
  return `packages-${host || 'machine'}-${date.toISOString().slice(0, 10)}.csv`
}
