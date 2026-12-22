export type Inline =
  | { type: 'text' | 'code' | 'bold'; text: string }
  | { type: 'link'; text: string; href: string }

export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'code'; text: string }

// Code, bold, [text](address), bare address
const TOKEN = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s<>"'`)]+)\)|(https?:\/\/[^\s<>"'`]+)/gi

function safeHref(address: string): string | null {
  try {
    const url = new URL(address)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function parseInline(text: string): Inline[] {
  const result: Inline[] = []
  let last = 0
  const plain = (value: string) => {
    if (!value) return
    const previous = result[result.length - 1]
    if (previous?.type === 'text') previous.text += value
    else result.push({ type: 'text', text: value })
  }
  for (const match of Array.from(text.matchAll(TOKEN))) {
    plain(text.slice(last, match.index ?? 0))
    last = (match.index ?? 0) + match[0].length
    const [whole, code, bold, label, target, address] = match
    if (code !== undefined) result.push({ type: 'code', text: code })
    else if (bold !== undefined) result.push({ type: 'bold', text: bold })
    else if (label !== undefined) {
      const href = safeHref(target)
      if (href) result.push({ type: 'link', text: label, href })
      else plain(whole)
    } else {
      // Punctuation after an address belongs to the sentence
      const trimmed = address.replace(/[.,;:!?)\]]+$/, '')
      const href = safeHref(trimmed)
      if (href) {
        result.push({ type: 'link', text: trimmed, href })
        plain(address.slice(trimmed.length))
      } else plain(whole)
    }
  }
  plain(text.slice(last))
  return result
}

/** A small subset of Markdown: headings, lists, paragraphs and fenced code. */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = []
  let code: string[] | null = null
  let list: { type: 'list'; ordered: boolean; items: Inline[][] } | null = null

  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trimStart().startsWith('```')) {
      if (code) {
        blocks.push({ type: 'code', text: code.join('\n') })
        code = null
      } else code = []
      list = null
      continue
    }
    if (code) {
      code.push(line)
      continue
    }
    const item = /^\s*(?:([-*])|\d+[.)])\s+(.*)$/.exec(line)
    if (item) {
      const ordered = !item[1]
      if (!list || list.ordered !== ordered) {
        list = { type: 'list', ordered, items: [] }
        blocks.push(list)
      }
      if (item[2].trim()) list.items.push(parseInline(item[2]))
      continue
    }
    list = null
    const heading = /^#{1,4}\s+(.*)$/.exec(line)
    if (heading) blocks.push({ type: 'heading', content: parseInline(heading[1]) })
    else if (line.trim()) blocks.push({ type: 'paragraph', content: parseInline(line) })
  }
  if (code) blocks.push({ type: 'code', text: code.join('\n') })
  return blocks
}

const SECRET = /(passwor[dt]|kennwort|secret|token|api.?key)\s*[:=]\s*\S/i

export function looksLikeCredentials(text: string): boolean {
  return SECRET.test(text)
}
