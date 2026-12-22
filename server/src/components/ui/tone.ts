export type Tone = 'neutral' | 'crit' | 'warn' | 'ok'

export const toneBadge: Record<Tone, string> = {
  neutral: 'bg-up2 text-ink',
  crit: 'bg-critbg text-crit',
  warn: 'bg-warnbg text-warn',
  ok: 'bg-okbg text-ok',
}
