/**
 * The one mail template: tables and inline styles, system font, no images but
 * the attached logo, no external resources. Light is the base, dark only by media query.
 */

import { LOGO_CID } from './logo'
import { clip, type Bar, type Block, type Fact, type ListRow, type Mail, type RenderedMail, type Todo, type Tone } from './model'
import { getEmailStrings } from './strings'

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** The configured server url without trailing slash, or null if it is not a web address. */
export function serverBase(serverUrl: string | null | undefined): string | null {
  if (!serverUrl) return null
  try {
    const url = new URL(serverUrl.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

const e = (value: string, max?: number) => escapeHtml(clip(value, max))

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const MONO = 'ui-monospace,Menlo,Consolas,monospace'
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"'
const LINE = 'border-top:1px solid #e4e6ea'

const INK = '#121317'
const MUT = '#5d626c'
const TONES: Record<Tone, string> = { crit: '#bf2f1d', warn: '#8a5600', ok: '#1b7044', mut: MUT }

const DARK = '.m-bg{background:#111215!important}.m-card{background:#1b1d21!important}.m-ink{color:#f4f5f7!important}.m-mut{color:#9ca1ab!important}.m-line{border-top-color:#2e3137!important}.m-box{background:#272a30!important}.m-crit{color:#ff9182!important}.m-warn{color:#efb765!important}.m-ok{color:#83d3a4!important}.m-btn{background:#f4f5f7!important}.m-btn a{color:#111215!important}.m-bar{background:#5a606b!important}.m-hot{background:#ffb56b!important}.m-off{background:#33363d!important}'
const NARROW = '.m-pad{padding:18px 0 26px!important}.m-in{padding:24px 18px 26px!important;border-radius:18px!important}.m-in0{padding-left:18px!important;padding-right:18px!important}.m-h{font-size:26px!important;line-height:31px!important;letter-spacing:-.5px!important}.m-full{width:100%!important}'

const mono = (size: number) => `font-family:${MONO};font-size:${size}px`
const tone = (t: Tone) => `class="m-${t}" style="color:${TONES[t]}"`

function pulse(bars: Bar[], caption: string, label: string): string {
  const cells = bars.map(([height, state]) => {
    const cls = state === 'off' ? 'm-off' : state === 'hot' ? 'm-hot' : 'm-bar'
    const color = state === 'off' ? '#dfe2e7' : state === 'hot' ? '#d9641a' : '#b9bec8'
    return `<td valign="bottom" height="46" style="height:46px;padding:0 1px;font-size:0;line-height:0"><div class="${cls}" style="background:${color};height:${Math.round(height)}px;border-radius:2px 2px 0 0;font-size:0;line-height:0">&nbsp;</div></td>`
  }).join('')
  return `<table ${TABLE} style="table-layout:fixed;margin:26px 0 8px" aria-label="${e(label)}"><tr>${cells}</tr></table><div class="m-mut" style="color:${MUT};font-size:13px;line-height:1.45">${e(caption, 300)}</div>`
}

const sectionTitle = (title: string, margin: string) =>
  `<div class="m-ink" style="color:${INK};font-size:17px;font-weight:600;margin:${margin}">${e(title)}</div>`

function todo(title: string, items: Todo[], base: string | null): string {
  const rows = items.map((item, i) => {
    const style = `color:${INK};font-size:16px;line-height:24px;font-weight:600;text-decoration:none`
    const head = base
      ? `<a href="${escapeHtml(base + item.path)}" class="m-ink" style="${style}">${e(item.title)}</a>`
      : `<span class="m-ink" style="${style}">${e(item.title)}</span>`
    return `<tr><td${i ? ` class="m-line" style="${LINE};padding:14px 0"` : ' style="padding:14px 0"'}><table ${TABLE}><tr><td class="m-${item.tone}" width="18" valign="top" style="color:${TONES[item.tone]};font-size:12px;line-height:24px">&#9679;</td><td>${head}<div class="m-mut" style="color:${MUT};font-size:14.5px;line-height:21px">${e(item.detail, 300)}</div></td><td width="24" align="right" class="m-mut" style="color:${MUT};font-size:18px">&rsaquo;</td></tr></table></td></tr>`
  }).join('')
  return `${sectionTitle(title, '30px 0 4px')}<table ${TABLE}>${rows}</table>`
}

function list(title: string, rows: ListRow[], more: string | undefined): string {
  const html = rows.map((row, i) => {
    const line = i ? `;${LINE}` : ''
    const cls = i ? ' m-line' : ''
    const name = row.monoTitle ? `<span style="${mono(14)}">${e(row.title)}</span>` : e(row.title, 300)
    const detail = row.detail
      ? `<div class="m-mut" style="color:${MUT};${row.monoDetail ? mono(13) : 'font-size:13.5px'};line-height:19px;word-break:break-word">${e(row.detail)}</div>`
      : ''
    const meta = row.meta ? `<span ${tone(row.metaTone ?? 'mut')}>${e(row.meta, 40)}</span>` : ''
    return `<tr><td class="m-ink${cls}" style="color:${INK};padding:11px 0;font-size:15px;line-height:21px;word-break:break-word${line}">${name}${detail}</td><td class="m-mut${cls}" align="right" valign="top" style="color:${MUT};padding:11px 0 11px 12px;font-size:13.5px;line-height:21px;white-space:nowrap${line}">${meta}</td></tr>`
  }).join('')
  const rest = more ? `<div class="m-mut" style="color:${MUT};font-size:13.5px;line-height:21px">${e(more)}</div>` : ''
  return `${sectionTitle(title, '28px 0 6px')}<table ${TABLE}>${html}</table>${rest}`
}

function facts(items: Fact[]): string {
  const rows = items.map((fact) => {
    const value = `<span${fact.tone ? ` ${tone(fact.tone)}` : ''}>${fact.mono ? `<span style="${mono(13)}">${e(fact.value)}</span>` : e(fact.value, 300)}</span>`
    const note = fact.note ? `<br><span class="m-mut" style="color:${MUT}">${e(fact.note)}</span>` : ''
    return `<tr><td class="m-mut" valign="top" style="color:${MUT};padding:6px 14px 6px 0;font-size:14px;line-height:20px;white-space:nowrap">${e(fact.label, 60)}</td><td class="m-ink" align="right" style="color:${INK};padding:6px 0;font-size:14px;line-height:20px;word-break:break-word">${value}${note}</td></tr>`
  }).join('')
  return `<table ${TABLE} class="m-box" style="background:#f1f2f4;border-radius:14px;margin:24px 0 0"><tr><td style="padding:10px 18px"><table ${TABLE}>${rows}</table></td></tr></table>`
}

function button(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 4px" class="m-full"><tr><td class="m-btn" align="center" style="background:${INK};border-radius:13px"><a href="${escapeHtml(href)}" style="display:block;color:#ffffff;padding:14px 24px;font-size:16px;line-height:20px;font-weight:600;text-decoration:none">${e(label)}</a></td></tr></table>`
}

function blockHtml(block: Block, base: string | null): string {
  switch (block.type) {
    case 'pulse': return pulse(block.bars, block.caption, block.label)
    case 'todo': return todo(block.title, block.items, base)
    case 'list': return list(block.title, block.rows, block.more)
    case 'facts': return facts(block.facts)
    case 'button': return base ? button(block.label, base + block.path) : ''
    case 'para': {
      const lead = block.lead ? `<b>${e(block.lead)}</b> ` : ''
      return `<p class="m-ink" style="color:${INK};font-size:15.5px;line-height:24px;margin:22px 0 0">${lead}${e(block.text, 500)}</p>`
    }
  }
}

function blockText(block: Block, base: string | null): string {
  switch (block.type) {
    case 'pulse': return clip(block.caption, 300)
    case 'todo':
      return [
        clip(block.title).toUpperCase(),
        ...block.items.map((item, i) => `${i + 1}. ${clip(item.title)}\n   ${clip(item.detail, 300)}`),
      ].join('\n')
    case 'list':
      return [
        clip(block.title).toUpperCase(),
        ...block.rows.map((row) => {
          const head = [clip(row.title, 300), row.meta && clip(row.meta, 40)].filter(Boolean).join('  ')
          return row.detail ? `- ${head}\n  ${clip(row.detail)}` : `- ${head}`
        }),
        ...(block.more ? [clip(block.more)] : []),
      ].join('\n')
    case 'facts':
      return block.facts
        .map((f) => `${clip(f.label, 60)}: ${clip(f.value, 300)}${f.note ? ` (${clip(f.note)})` : ''}`)
        .join('\n')
    case 'button': return base ? `${clip(block.label)}: ${base}${block.path}` : ''
    case 'para': return clip(block.lead ? `${block.lead} ${block.text}` : block.text, 600)
  }
}

const SETTINGS_PATH = '/settings/notifications'

export function renderMail(mail: Mail, serverUrl: string | null | undefined): RenderedMail {
  const base = serverBase(serverUrl)
  const change = getEmailStrings(mail.lang).change
  const subject = clip(mail.subject, 150)
  const [first, second] = mail.heading
  const sub = second ? `<br><span class="m-mut" style="color:${MUT}">${e(second, 300)}</span>` : ''
  const settings = base
    ? ` <a href="${escapeHtml(base + SETTINGS_PATH)}" class="m-mut" style="color:${MUT};text-decoration:underline">${e(change)}</a>`
    : ''

  const html = `<!DOCTYPE html>
<html lang="${mail.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(subject)}</title><style>@media (prefers-color-scheme: dark){${DARK}}@media (max-width:620px){${NARROW}}</style></head>
<body class="m-bg" style="margin:0;padding:0;background:#f1f2f4"><div class="m-bg" style="background:#f1f2f4;font-family:${FONT};-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden">${e(mail.preheader, 200)}</div><table ${TABLE}><tr><td align="center" class="m-pad" style="padding:28px 16px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr><td class="m-in0" style="padding:0 34px 14px"><table ${TABLE}><tr><td width="28" valign="middle" style="width:28px;line-height:0"><img src="cid:${LOGO_CID}" width="28" height="28" alt="" style="display:block;border:0"></td><td class="m-ink" valign="middle" style="color:${INK};padding-left:10px;white-space:nowrap;font-size:15px;line-height:20px;font-weight:600">ControlSphere</td><td class="m-mut" align="right" valign="middle" style="color:${MUT};padding-left:16px;font-size:13.5px;line-height:20px">${e(mail.when)}</td></tr></table></td></tr><tr><td class="m-card m-in" style="background:#ffffff;border-radius:20px;padding:32px 34px 34px"><h1 class="m-ink m-h" style="color:${INK};margin:0;font-size:31px;line-height:36px;font-weight:600;letter-spacing:-.7px;word-break:break-word">${e(first, 300)}${sub}</h1>${mail.blocks.map((b) => blockHtml(b, base)).join('')}</td></tr><tr><td class="m-mut m-in0" style="color:${MUT};padding:18px 34px 0;font-size:13px;line-height:19px">${e(mail.footer, 400)}${settings}</td></tr></table></td></tr></table></div></body></html>`

  const text = [
    [clip(first, 300), second && clip(second, 300)].filter(Boolean).join('\n'),
    ...mail.blocks.map((b) => blockText(b, base)),
    ['--', clip(mail.footer, 400), ...(base ? [`${change}: ${base}${SETTINGS_PATH}`] : [])].join('\n'),
  ].filter(Boolean).join('\n\n')

  return { subject, html, text }
}
