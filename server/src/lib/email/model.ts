/**
 * Content of a mail as plain data. render.ts turns it into HTML and plain text,
 * so nothing that comes from outside is ever handled as markup.
 */

export type Tone = 'crit' | 'warn' | 'ok' | 'mut'

/** Height in pixels and state of one bar of a pulse */
export type Bar = [height: number, state: 'normal' | 'hot' | 'off']

export interface Todo {
  tone: Tone
  title: string
  detail: string
  path: string
}

export interface ListRow {
  title: string
  detail?: string
  meta?: string
  metaTone?: Tone
  monoTitle?: boolean
  monoDetail?: boolean
}

export interface Fact {
  label: string
  value: string
  note?: string
  mono?: boolean
  tone?: Tone
}

export type Block =
  | { type: 'pulse'; bars: Bar[]; caption: string; label: string }
  | { type: 'todo'; title: string; items: Todo[] }
  | { type: 'list'; title: string; rows: ListRow[]; more?: string }
  | { type: 'facts'; facts: Fact[] }
  | { type: 'button'; label: string; path: string }
  | { type: 'para'; text: string; lead?: string }

export interface Mail {
  lang: 'de' | 'en'
  subject: string
  preheader: string
  when: string
  /** The second sentence is printed in grey */
  heading: [string, string?]
  blocks: Block[]
  footer: string
}

export interface RenderedMail {
  subject: string
  html: string
  text: string
}

/** One line, bounded length: hostile or huge values cannot break the layout or the size limit. */
export function clip(value: unknown, max = 200): string {
  const line = String(value ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029\s]+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** Bar heights for load values in percent; null means no reading. */
export function toBars(values: Array<{ value: number | null; hot: boolean }>): Bar[] {
  const peak = values.reduce((max, v) => Math.max(max, v.value ?? 0), 0)
  const full = Math.max(13, peak * 1.05)
  return values.map(({ value, hot }) =>
    value === null ? [3, 'off'] : [Math.max(3, Math.round((value / full) * 44)), hot ? 'hot' : 'normal'])
}

/** Load in percent from which a bar is highlighted, as on the overview */
export const WARM_AT = 72
