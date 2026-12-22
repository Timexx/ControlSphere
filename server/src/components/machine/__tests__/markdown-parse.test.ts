import { describe, expect, it } from 'vitest'
import { looksLikeCredentials, parseInline, parseMarkdown } from '../markdown-parse'

describe('parseMarkdown', () => {
  it('reads headings, lists, paragraphs and code', () => {
    expect(parseMarkdown('## Dienste\n- **nginx**\n- `cron`\n\nText\n```bash\nls -l\n```').map((b) => b.type))
      .toEqual(['heading', 'list', 'paragraph', 'code'])
    expect(parseMarkdown('```\n<b>\n# no heading')).toEqual([{ type: 'code', text: '<b>\n# no heading' }])
  })

  it('keeps markup as plain text', () => {
    const hostile = '<script>alert(1)</script> <img src=x onerror=alert(1)>'
    expect(parseMarkdown(hostile)).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: hostile }] }])
  })

  it('never links other schemes', () => {
    for (const text of ['javascript:alert(1)', '[x](javascript:alert(1))', 'data:text/html,<b>', 'JAVASCRIPT://%0aalert(1)']) {
      expect(parseInline(text).every((part) => part.type !== 'link')).toBe(true)
    }
  })

  it('links bare addresses without the punctuation around them', () => {
    expect(parseInline('see (https://example.org/a).')).toEqual([
      { type: 'text', text: 'see (' },
      { type: 'link', text: 'https://example.org/a', href: 'https://example.org/a' },
      { type: 'text', text: ').' },
    ])
  })

  it('reads links with a text', () => {
    expect(parseInline('see [wiki](https://a.example/x).')).toEqual([
      { type: 'text', text: 'see ' },
      { type: 'link', text: 'wiki', href: 'https://a.example/x' },
      { type: 'text', text: '.' },
    ])
  })

  it('stops an address at quotes and brackets', () => {
    const [link] = parseInline('http://a.example/"onmouseover="x')
    expect(link).toEqual({ type: 'link', text: 'http://a.example/', href: 'http://a.example/' })
  })
})

describe('looksLikeCredentials', () => {
  it('notices a written down password', () => {
    expect(looksLikeCredentials('Passwort: hunter2')).toBe(true)
    expect(looksLikeCredentials('API_KEY=abc')).toBe(true)
    expect(looksLikeCredentials('Passwort liegt im Tresor')).toBe(false)
  })
})
