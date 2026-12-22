import { describe, expect, it } from 'vitest'
import { tokens, type Tokens } from '../tokens'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const TEXT: Array<[keyof Tokens, Array<keyof Tokens>]> = [
  ['ink', ['bg', 'up', 'up2']],
  ['mut', ['bg', 'up', 'up2']],
  ['crit', ['bg', 'up', 'critbg']],
  ['warn', ['bg', 'up', 'warnbg']],
  ['ok', ['bg', 'up', 'okbg']],
  ['onbtn', ['btn']],
]
const GRAPHIC: Array<[keyof Tokens, Array<keyof Tokens>]> = [
  ['foc', ['bg', 'up', 'up2']],
  ['lo', ['bg', 'up']],
  ['hi', ['bg', 'up']],
  ['cf', ['bg', 'up']],
  ['wf', ['up']],
  ['mf', ['up']],
]

// WCAG AA: 4.5 for text, 3 for graphics
describe.each(['light', 'dark'] as const)('%s colours', (name) => {
  const theme = tokens[name]
  const pairs = (list: typeof TEXT) => list.flatMap(([front, backs]) => backs.map((back) => [front, back] as const))

  it.each(pairs(TEXT))('%s is readable on %s', (front, back) => {
    expect(contrast(theme[front], theme[back])).toBeGreaterThanOrEqual(4.5)
  })
  it.each(pairs(GRAPHIC))('%s stands out on %s', (front, back) => {
    expect(contrast(theme[front], theme[back])).toBeGreaterThanOrEqual(3)
  })
})
