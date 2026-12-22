import { cn } from '@/lib/utils'

const tones = {
  ok: 'bg-ok',
  crit: 'bg-crit',
  warn: 'bg-warn',
  off: 'shadow-[inset_0_0_0_1.5px_var(--mut)]',
}

export default function StatusDot({ tone }: { tone: 'ok' | 'crit' | 'warn' | 'off' }) {
  return <span aria-hidden className={cn('inline-block h-[7px] w-[7px] flex-none rounded-full', tones[tone])} />
}
