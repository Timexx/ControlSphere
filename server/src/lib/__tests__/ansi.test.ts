import { describe, expect, it } from 'vitest'
import { parseAnsi } from '@/lib/ansi'

const plain = (input: string) => parseAnsi(input).map((span) => span.text).join('')
const ESC = '\x1b'

describe('parseAnsi colors', () => {
  it('returns plain text as one span', () => {
    expect(parseAnsi('a\nb\n')).toEqual([{ text: 'a\nb\n' }])
    expect(parseAnsi('')).toEqual([])
  })

  it('applies and resets colors, including the empty reset', () => {
    const spans = parseAnsi(`${ESC}[31mred${ESC}[0m ${ESC}[92;44mgreen${ESC}[m end`)
    expect(spans).toEqual([
      { text: 'red', style: { color: '#f87171' } },
      { text: ' ' },
      { text: 'green', style: { color: '#86efac', backgroundColor: '#60a5fa' } },
      { text: ' end' },
    ])
  })

  it('supports 256 colors and true color', () => {
    expect(parseAnsi(`${ESC}[38;5;196ma`)[0].style).toEqual({ color: 'rgb(255, 0, 0)' })
    expect(parseAnsi(`${ESC}[48;5;232ma`)[0].style).toEqual({ backgroundColor: 'rgb(8, 8, 8)' })
    expect(parseAnsi(`${ESC}[38;2;1;2;3ma`)[0].style).toEqual({ color: 'rgb(1, 2, 3)' })
    expect(parseAnsi(`${ESC}[48:2::4:5:6ma`)[0].style).toEqual({ backgroundColor: 'rgb(4, 5, 6)' })
  })

  it('handles text attributes and their off codes', () => {
    const spans = parseAnsi(`${ESC}[1;2;3;4ma${ESC}[22mb${ESC}[23;24mc`)
    expect(spans.map((s) => s.className)).toEqual([
      'font-bold opacity-60 italic underline',
      'italic underline',
      undefined,
    ])
  })

  it('resets single colors with 39 and 49', () => {
    const spans = parseAnsi(`${ESC}[31;41ma${ESC}[39mb${ESC}[49mc`)
    expect(spans[1]).toEqual({ text: 'b', style: { backgroundColor: '#f87171' } })
    expect(spans[2]).toEqual({ text: 'c' })
  })

  it('keeps the color across lines', () => {
    const spans = parseAnsi(`${ESC}[32ma\nb`)
    expect(spans.map((s) => s.text)).toEqual(['a', '\n', 'b'])
    expect(spans[2].style).toEqual({ color: '#4ade80' })
  })
})

describe('parseAnsi other sequences', () => {
  it('removes CSI, OSC, charset selection and single escapes', () => {
    expect(plain(`${ESC}[?25la${ESC}[2Jb${ESC}[10;5Hc`)).toBe('abc')
    expect(plain(`${ESC}]0;window title\x07a${ESC}]8;;http://x${ESC}\\b`)).toBe('ab')
    expect(plain(`${ESC}(Ba${ESC}=b${ESC}7c${ESC}\nd`)).toBe('abc\nd')
  })

  it('hides an incomplete sequence at the end', () => {
    expect(plain(`ok${ESC}`)).toBe('ok')
    expect(plain(`ok${ESC}[38;5;`)).toBe('ok')
    expect(plain(`ok${ESC}]0;tit`)).toBe('ok')
    expect(plain(`ok${ESC}(`)).toBe('ok')
  })

  it('does not let a broken title swallow later lines', () => {
    expect(plain(`${ESC}]0;broken\nnext`)).toBe('\nnext')
  })
})

describe('parseAnsi line editing', () => {
  it('treats CRLF as a line break', () => {
    expect(plain('a\r\nb\r\n')).toBe('a\nb\n')
  })

  it('overwrites the line on carriage return', () => {
    expect(plain('  0%\r 50%\r100%\ndone')).toBe('100%\ndone')
    expect(plain('abcdef\rxy')).toBe('xycdef')
    expect(plain(`Reading lists... 99%\r${ESC}[KDone`)).toBe('Done')
    expect(plain(`long line${ESC}[2K\rnew`)).toBe('new')
  })

  it('keeps the output when it ends with a carriage return', () => {
    expect(plain('50%\r')).toBe('50%')
  })

  it('deletes with backspace', () => {
    expect(plain('abc\bd')).toBe('abd')
    expect(plain('ab\b \b')).toBe('a')
    expect(plain('\b\ba')).toBe('a')
  })

  it('keeps umlauts and emoji intact', () => {
    expect(plain('Überprüfung ✓ 🚀')).toBe('Überprüfung ✓ 🚀')
    expect(plain('🚀\bx')).toBe('x')
    expect(plain('🚀a\rö')).toBe('öa')
  })
})

describe('parseAnsi performance', () => {
  const fill = (unit: string) => unit.repeat(Math.ceil(1_000_000 / unit.length))

  it.each([
    ['colored lines', fill(`${ESC}[32mok${ESC}[0m package installed\r\n`)],
    ['one long line', fill('x')],
    ['progress updates', fill('\r 42% [=====>    ]')],
    ['unterminated sequences', fill(`${ESC}]${ESC}[1;`)],
    ['erase and backspace', fill(`abc\b${ESC}[K`)],
  ])('parses 1 MB of %s in under a second', (_name, input) => {
    const started = performance.now()
    parseAnsi(input)
    expect(performance.now() - started).toBeLessThan(1000)
  })
})
