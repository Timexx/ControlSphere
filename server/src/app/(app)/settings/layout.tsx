'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

const AREAS = [
  { key: 'general', href: '/settings' },
  { key: 'people', href: '/settings/users' },
  { key: 'notifications', href: '/settings/notifications' },
  { key: 'logs', href: '/settings/logs' },
  { key: 'update', href: '/settings/update' },
] as const

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('settings.nav')
  const pathname = usePathname()
  const bar = useRef<HTMLElement>(null)

  // On phones the current area may be outside. scrollIntoView would also move the page.
  useEffect(() => {
    const current = bar.current?.querySelector<HTMLElement>('[aria-current]')
    if (bar.current && current) {
      bar.current.scrollLeft = current.offsetLeft - bar.current.offsetLeft - (bar.current.clientWidth - current.offsetWidth) / 2
    }
  }, [pathname])

  return (
    <>
      <nav
        ref={bar}
        aria-label={t('label')}
        className="-mx-4 mt-3 flex gap-1 overflow-x-auto border-b border-edge px-1.5 [scrollbar-width:none] min-[600px]:mx-0 min-[600px]:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {AREAS.map(({ key, href }) => {
          const current = pathname === href
          return (
            <Link
              key={key}
              href={href}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'relative flex h-11 flex-none items-center whitespace-nowrap rounded-t-[10px] px-2.5 text-body transition-colors focus-visible:outline-offset-[-2px]',
                current
                  ? 'font-medium text-ink after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-t-[2px] after:bg-ink'
                  : 'text-mut hover:text-ink',
              )}
            >
              {t(key)}
            </Link>
          )
        })}
      </nav>
      {children}
    </>
  )
}
