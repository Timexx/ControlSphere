'use client'

import Link from 'next/link'
import { History, LayoutGrid, Shield, SlidersHorizontal, TerminalSquare, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import BrandMark from '@/components/ui/BrandMark'
import { cn } from '@/lib/utils'
import { activeSection, visiblePages, type Role, type Section } from './routes'

const ICONS: Record<Section, LucideIcon> = {
  overview: LayoutGrid,
  security: Shield,
  commands: TerminalSquare,
  audit: History,
  system: SlidersHorizontal,
}

interface RailProps {
  role: Role | null
  pathname: string
  hasCritical: boolean
  updateAvailable: boolean
  className?: string
}

export default function Rail({ role, pathname, hasCritical, updateAvailable, className }: RailProps) {
  const t = useTranslations('shell')
  const active = activeSection(pathname)

  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'fixed bottom-[var(--dock-b,0px)] left-0 right-[var(--dock-r,0px)] z-30 flex h-[calc(68px+env(safe-area-inset-bottom))] items-center justify-around bg-up px-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--edge)]',
        'min-[600px]:sticky min-[600px]:bottom-auto min-[600px]:right-auto min-[600px]:top-0 min-[600px]:h-[calc(100dvh-var(--dock-b,0px))] min-[600px]:flex-col min-[600px]:justify-start min-[600px]:gap-1 min-[600px]:self-start min-[600px]:overflow-y-auto min-[600px]:bg-transparent min-[600px]:px-0 min-[600px]:py-4 min-[600px]:shadow-none',
        className,
      )}
    >
      <Link href="/" aria-label={t('home')} className="mb-3 hidden flex-none rounded-[10px] min-[600px]:block">
        <BrandMark className="h-10 w-10" />
      </Link>
      {visiblePages(role).map(({ section, href }) => {
        const Icon = ICONS[section]
        const notice = section === 'security' && hasCritical
          ? { label: t('nav.criticalNotice'), color: 'bg-crit' }
          : section === 'system' && updateAvailable
            ? { label: t('nav.updateNotice'), color: 'bg-warn' }
            : null
        return (
          <Link
            key={section}
            href={href}
            aria-current={active === section ? 'page' : undefined}
            className="relative grid h-[54px] w-[66px] flex-none place-content-center justify-items-center gap-[3px] rounded-[10px] text-[11.5px] leading-tight text-mut transition-colors hover:text-ink aria-[current=page]:text-ink min-[600px]:aria-[current=page]:bg-up"
          >
            <Icon aria-hidden className="h-[21px] w-[21px]" />
            {t(`nav.${section}`)}
            {notice && (
              <>
                <span aria-hidden className={cn('absolute right-[18px] top-2 h-[7px] w-[7px] rounded-full', notice.color)} />
                <span className="sr-only">, {notice.label}</span>
              </>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
