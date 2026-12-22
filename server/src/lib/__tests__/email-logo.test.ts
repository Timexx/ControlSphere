import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LOGO_CID, logoAttachment } from '../email/logo'
import { renderMail } from '../email/render'

const PATH = /d="(M8 34[^"]+)"/

describe('logo', () => {
  it('is attached under the name the mail refers to', () => {
    const { html } = renderMail({ lang: 'de', subject: 's', preheader: '', when: '', heading: ['h'], blocks: [], footer: '' }, null)
    expect(html).toContain(`src="cid:${LOGO_CID}"`)
    expect(logoAttachment.cid).toBe(LOGO_CID)
    expect(logoAttachment.content.subarray(1, 4).toString()).toBe('PNG')
  })

  it('is the same drawing in the app and in the browser tab', () => {
    const app = PATH.exec(readFileSync('src/components/ui/BrandMark.tsx', 'utf8'))?.[1]
    expect(app).toBeTruthy()
    expect(PATH.exec(readFileSync('public/favicon.svg', 'utf8'))?.[1]).toBe(app)
  })
})
