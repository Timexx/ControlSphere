// Turns raw command output into styled spans, the way a terminal would show it.
// Note: src/lib is not scanned by Tailwind; CommandOutput lists the class names used here.

export interface AnsiSpan {
  text: string
  className?: string
  style?: { color?: string; backgroundColor?: string }
}

type Style = Omit<AnsiSpan, 'text'>

interface Sgr {
  fg?: string
  bg?: string
  bold: boolean
  dim: boolean
  italic: boolean
  underline: boolean
}

// 0-7 normal, 8-15 bright; tuned for a dark background
const PALETTE = [
  '#64748b', '#f87171', '#4ade80', '#facc15', '#60a5fa', '#c084fc', '#22d3ee', '#e2e8f0',
  '#94a3b8', '#fca5a5', '#86efac', '#fde047', '#93c5fd', '#d8b4fe', '#67e8f9', '#ffffff',
]
const CUBE = [0, 95, 135, 175, 215, 255]
const PLAIN: Style = {}

const isByte = (n: number) => Number.isInteger(n) && n >= 0 && n <= 255
const rgb = (r: number, g: number, b: number) =>
  isByte(r) && isByte(g) && isByte(b) ? `rgb(${r}, ${g}, ${b})` : undefined

function color256(n: number): string | undefined {
  if (!isByte(n)) return undefined
  if (n < 16) return PALETTE[n]
  if (n < 232) {
    const i = n - 16
    return rgb(CUBE[Math.floor(i / 36)], CUBE[Math.floor(i / 6) % 6], CUBE[i % 6])
  }
  const gray = 8 + (n - 232) * 10
  return rgb(gray, gray, gray)
}

const emptySgr = (): Sgr => ({ bold: false, dim: false, italic: false, underline: false })

function applySgr(sgr: Sgr, params: string): void {
  const items = params.split(';')
  for (let i = 0; i < items.length; i++) {
    const sub = items[i].split(':')
    const code = Number(sub[0]) // '' counts as 0
    if (code === 38 || code === 48) {
      let color: string | undefined
      if (sub.length > 1) {
        // colon form: 38:5:n or 38:2::r:g:b
        if (sub[1] === '5') color = color256(Number(sub[2]))
        else if (sub[1] === '2' && sub.length >= 5) {
          const [r, g, b] = sub.slice(-3).map(Number)
          color = rgb(r, g, b)
        }
      } else if (items[i + 1] === '5') {
        color = color256(Number(items[i + 2] ?? NaN))
        i += 2
      } else if (items[i + 1] === '2') {
        color = rgb(Number(items[i + 2] ?? NaN), Number(items[i + 3] ?? NaN), Number(items[i + 4] ?? NaN))
        i += 4
      }
      if (color) {
        if (code === 38) sgr.fg = color
        else sgr.bg = color
      }
    } else if (code === 0) {
      Object.assign(sgr, emptySgr(), { fg: undefined, bg: undefined })
    } else if (code === 1) sgr.bold = true
    else if (code === 2) sgr.dim = true
    else if (code === 3) sgr.italic = true
    else if (code === 4) sgr.underline = sub[1] !== '0'
    else if (code === 22) sgr.bold = sgr.dim = false
    else if (code === 23) sgr.italic = false
    else if (code === 24) sgr.underline = false
    else if (code === 39) sgr.fg = undefined
    else if (code === 49) sgr.bg = undefined
    else if (code >= 30 && code <= 37) sgr.fg = PALETTE[code - 30]
    else if (code >= 90 && code <= 97) sgr.fg = PALETTE[code - 90 + 8]
    else if (code >= 40 && code <= 47) sgr.bg = PALETTE[code - 40]
    else if (code >= 100 && code <= 107) sgr.bg = PALETTE[code - 100 + 8]
  }
}

function toStyle(sgr: Sgr): Style {
  const classes: string[] = []
  if (sgr.bold) classes.push('font-bold')
  if (sgr.dim) classes.push('opacity-60')
  if (sgr.italic) classes.push('italic')
  if (sgr.underline) classes.push('underline')
  const result: Style = {}
  if (classes.length) result.className = classes.join(' ')
  if (sgr.fg || sgr.bg) {
    result.style = {}
    if (sgr.fg) result.style.color = sgr.fg
    if (sgr.bg) result.style.backgroundColor = sgr.bg
  }
  return result
}

/**
 * Parses SGR colors, carriage return, backspace and "erase line"; drops all other
 * escape and control sequences. Single pass, linear in the input length.
 */
export function parseAnsi(text: string): AnsiSpan[] {
  const spans: AnsiSpan[] = []
  let spanStyle: Style = PLAIN
  let spanText = ''
  const emit = (style: Style, chunk: string) => {
    if (style !== spanStyle) {
      if (spanText) spans.push({ text: spanText, ...spanStyle })
      spanText = ''
      spanStyle = style
    }
    spanText += chunk
  }

  // The current line as cells, so that '\r' and '\b' can overwrite
  let chars: string[] = []
  let styles: Style[] = []
  let cursor = 0
  const commitLine = () => {
    let start = 0
    for (let i = 1; i <= chars.length; i++) {
      if (i === chars.length || styles[i] !== styles[start]) {
        emit(styles[start], chars.slice(start, i).join(''))
        start = i
      }
    }
    chars = []
    styles = []
    cursor = 0
  }

  const sgr = emptySgr()
  const interned = new Map<string, Style>([['|||||', PLAIN]])
  let current = PLAIN
  const selectStyle = (params: string) => {
    applySgr(sgr, params)
    const key = [sgr.fg, sgr.bg, sgr.bold || '', sgr.dim || '', sgr.italic || '', sgr.underline || ''].join('|')
    let style = interned.get(key)
    if (!style) interned.set(key, (style = toStyle(sgr)))
    current = style
  }

  const length = text.length
  const inRange = (index: number, from: number, to: number) => {
    const c = text.charCodeAt(index) // NaN past the end
    return c >= from && c <= to
  }

  /** Index after the escape sequence starting at `start`; `length` if it is incomplete. */
  const skipEscape = (start: number): number => {
    let i = start + 1
    if (i >= length) return length
    const intro = text[i]

    if (intro === '[') {
      const paramStart = ++i
      while (inRange(i, 0x30, 0x3f)) i++
      const paramEnd = i
      while (inRange(i, 0x20, 0x2f)) i++
      if (i >= length) return length
      // Broken sequence: drop what was read, handle the offending character normally
      if (!inRange(i, 0x40, 0x7e)) return i
      const final = text[i]
      const params = text.slice(paramStart, paramEnd)
      if (paramEnd === i && !/^[<=>?]/.test(params)) {
        if (final === 'm') selectStyle(params)
        else if (final === 'K') {
          if (params === '' || params === '0') {
            chars.length = styles.length = cursor
          } else if (params === '2') {
            chars.length = styles.length = cursor = 0
          }
        }
      }
      return i + 1
    }

    // OSC (ends with BEL or ST), DCS / SOS / PM / APC (end with ST)
    if (intro === ']' || intro === 'P' || intro === 'X' || intro === '^' || intro === '_') {
      for (i++; i < length; i++) {
        const c = text[i]
        if (c === '\x07') return i + 1
        if (c === '\x1b') {
          if (i + 1 >= length) return length
          return text[i + 1] === '\\' ? i + 2 : i
        }
        // An unterminated string must not swallow the following lines
        if (c === '\n') return i
      }
      return length
    }

    // Character set selection and the like: intermediates plus one final byte
    if (inRange(i, 0x20, 0x2f)) {
      while (inRange(i, 0x20, 0x2f)) i++
      if (i >= length) return length
      return inRange(i, 0x30, 0x7e) ? i + 1 : i
    }

    return inRange(i, 0x30, 0x7e) ? i + 1 : i
  }

  let i = 0
  while (i < length) {
    const code = text.charCodeAt(i)
    if (code === 0x1b) {
      i = skipEscape(i)
      continue
    }
    if (code === 0x0a) {
      commitLine()
      emit(PLAIN, '\n')
    } else if (code === 0x0d) {
      cursor = 0
    } else if (code === 0x08) {
      if (cursor > 0) {
        if (cursor === chars.length) {
          chars.pop()
          styles.pop()
        }
        cursor--
      }
    } else if ((code >= 0x20 && code !== 0x7f && !(code >= 0x80 && code <= 0x9f)) || code === 0x09) {
      let char = text[i]
      // keep surrogate pairs (emoji) in one cell
      if (code >= 0xd800 && code <= 0xdbff && inRange(i + 1, 0xdc00, 0xdfff)) char += text[++i]
      chars[cursor] = char
      styles[cursor] = current
      cursor++
    }
    i++
  }
  commitLine()
  if (spanText) spans.push({ text: spanText, ...spanStyle })
  return spans
}
