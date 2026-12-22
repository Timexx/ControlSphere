import CodeBlock from '@/components/ui/CodeBlock'
import { parseMarkdown, type Inline } from './markdown-parse'

function inline(parts: Inline[]) {
  return parts.map((part, i) => {
    if (part.type === 'code') return <code key={i} className="rounded-md bg-up2 px-1.5 py-0.5 font-mono text-code">{part.text}</code>
    if (part.type === 'bold') return <b key={i} className="font-semibold">{part.text}</b>
    if (part.type === 'link') {
      return (
        <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">
          {part.text}
        </a>
      )
    }
    return part.text
  })
}

/** Renders to React elements only, so text can never become markup. */
export default function Markdown({ source, copyLabel }: { source: string; copyLabel: string }) {
  return (
    <div className="grid max-w-[68ch] grid-cols-[minmax(0,1fr)] gap-2 break-words text-body leading-relaxed">
      {parseMarkdown(source).map((block, i) => {
        if (block.type === 'code') return <CodeBlock key={i} text={block.text} label={copyLabel} />
        if (block.type === 'heading') return <h3 key={i} className="mt-2 font-medium">{inline(block.content)}</h3>
        if (block.type === 'paragraph') return <p key={i}>{inline(block.content)}</p>
        const List = block.ordered ? 'ol' : 'ul'
        return (
          <List key={i} className={`grid gap-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-mut`}>
            {block.items.map((item, k) => <li key={k}>{inline(item)}</li>)}
          </List>
        )
      })}
    </div>
  )
}
