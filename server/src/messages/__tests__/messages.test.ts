import { describe, expect, it } from 'vitest'
import de from '../de'
import en from '../en'

function leaves(node: unknown, path = ''): Array<[string, unknown]> {
  if (node === null || typeof node !== 'object') return [[path, node]]
  return Object.entries(node).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key))
}

// Not the branches of a plural or select, whose text may be a single word
const PLACEHOLDER = /(?<!(?:zero|one|two|few|many|other|true|false|=\d+)\s?)\{\s*(\w+)\s*[,}]/g
const placeholders = (text: string) => [...new Set([...text.matchAll(PLACEHOLDER)].map((match) => match[1]))].sort()

describe('messages', () => {
  const german = new Map(leaves(de))
  const english = new Map(leaves(en))

  it('exist in both languages', () => {
    expect([...german.keys()].filter((key) => !english.has(key))).toEqual([])
    expect([...english.keys()].filter((key) => !german.has(key))).toEqual([])
  })

  it('are not empty', () => {
    expect([...german, ...english].filter(([, text]) => typeof text !== 'string' || !text.trim())).toEqual([])
  })

  it('use the same placeholders', () => {
    const different = [...german].filter(([key, text]) =>
      String(placeholders(String(text))) !== String(placeholders(String(english.get(key) ?? ''))))
    expect(different.map(([key]) => key)).toEqual([])
  })
})
