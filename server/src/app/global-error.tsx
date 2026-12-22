'use client'

import type { CSSProperties } from 'react'
import de from '@/messages/de/errorPages'
import en from '@/messages/en/errorPages'

// Replaces the root layout: no providers, translations or stylesheet to rely on
const action: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 13,
  border: '1px solid ButtonBorder', background: 'ButtonFace', color: 'ButtonText', font: 'inherit',
  textDecoration: 'none', cursor: 'pointer',
}

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset(): void }) {
  return (
    <html lang="de" style={{ colorScheme: 'light dark' }}>
      <body style={{ margin: 0, background: 'Canvas', color: 'CanvasText', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}>
        <main role="alert" style={{ maxWidth: 520, margin: '0 auto', padding: '48px 16px' }}>
          {([['de', de], ['en', en]] as const).map(([lang, text]) => (
            <section key={lang} lang={lang} style={{ marginBottom: 32 }}>
              <h1 style={{ fontSize: 22, fontWeight: 500, margin: '0 0 4px' }}>{text.error.title}</h1>
              <p style={{ margin: '0 0 12px' }}>{text.error.text}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" onClick={() => reset()} style={action}>{text.error.retry}</button>
                {/* A full reload: the router may be what is broken */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" style={action}>{text.home}</a>
              </div>
            </section>
          ))}
          {error.digest && <p style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{error.digest}</p>}
        </main>
      </body>
    </html>
  )
}
