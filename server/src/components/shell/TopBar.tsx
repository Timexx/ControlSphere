'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Search, Unlock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import BrandMark from '@/components/ui/BrandMark'
import { useStepUp } from '@/components/StepUpProvider'
import { formatClock } from './clock'
import UserMenu from './UserMenu'

/** The running approval for critical actions; ends it on click. */
function ApprovalChip() {
  const t = useTranslations('shell')
  const { grantedUntil, revoke } = useStepUp()
  const until = grantedUntil ?? 0
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setNow(Date.now())
    if (until <= Date.now()) return
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [until])

  if (until <= now) return null
  const time = formatClock(Math.ceil((until - now) / 1000))

  return (
    <button
      type="button"
      onClick={revoke}
      aria-label={t('approval.endLabel', { time })}
      title={t('approval.end')}
      className="flex h-11 flex-none items-center gap-[7px] whitespace-nowrap rounded-xl bg-up px-3 text-side min-[600px]:h-9"
    >
      <Unlock aria-hidden className="h-4 w-4" />
      <span className="hidden min-[600px]:inline">{t('approval.label')}</span>
      <b className="font-medium tabular-nums">{time}</b>
    </button>
  )
}

interface TopBarProps {
  onSearch: () => void
  onAddMachine: () => void
}

export default function TopBar({ onSearch, onAddMachine }: TopBarProps) {
  const t = useTranslations('shell')
  const [isMac, setIsMac] = useState<boolean | null>(null)

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform))
  }, [])

  return (
    <header className="flex items-center gap-2.5">
      <Link href="/" aria-label={t('home')} className="flex-none rounded-xl min-[600px]:hidden">
        <BrandMark className="h-11 w-11" />
      </Link>
      <button
        type="button"
        onClick={onSearch}
        aria-haspopup="dialog"
        className="flex h-11 min-w-0 max-w-[440px] flex-1 items-center gap-2.5 overflow-hidden whitespace-nowrap rounded-[14px] bg-up pl-3.5 pr-2 text-left text-mut shadow-[inset_0_0_0_1px_var(--edge)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--mut)]"
      >
        <Search aria-hidden className="h-[18px] w-[18px] flex-none" />
        <span className="truncate">{t('search.button')}</span>
        {isMac !== null && (
          <kbd className="ml-auto hidden rounded-lg bg-up2 px-2 py-[7px] font-mono text-[12px] leading-none text-ink min-[600px]:block [[data-cramped]_&]:hidden">
            {isMac ? '⌘ K' : t('search.ctrlKey')}
          </kbd>
        )}
      </button>
      <div className="ml-auto flex items-center gap-2.5">
        <ApprovalChip />
        <UserMenu onAddMachine={onAddMachine} />
      </div>
    </header>
  )
}
