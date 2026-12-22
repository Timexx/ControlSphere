'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { LogOut, Plus, User } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useSession } from '@/components/SessionProvider'
import Button from '@/components/ui/Button'
import Segmented from '@/components/ui/Segmented'
import { useToast } from '@/components/ui/Toast'
import { locales } from '@/i18n'
import { applyTheme, parseTheme } from '@/theme/theme'
import { formatClock } from './clock'
import { logout } from './logout'
import { mayChange } from './routes'

type Appearance = 'light' | 'dark' | 'system'

const LANGUAGE_NAMES: Record<string, string> = { de: 'Deutsch', en: 'English' }

export default function UserMenu({ onAddMachine }: { onAddMachine: () => void }) {
  const t = useTranslations('shell')
  const locale = useLocale()
  const toast = useToast()
  const { role, username, remaining, refresh } = useSession()
  const [open, setOpen] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>('system')
  const [busy, setBusy] = useState<'refresh' | 'language' | 'logout' | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    // The command palette can change it too, so read it on every opening
    setAppearance(parseTheme(document.documentElement.dataset.theme) ?? 'system')
    panel.current?.focus()
    const outside = (event: PointerEvent) => {
      if (wrapper.current?.contains(event.target as Node)) return
      setOpen(false)
      // Only if the click did not move the focus somewhere else
      setTimeout(() => {
        if (document.activeElement === document.body) trigger.current?.focus()
      })
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  // The exact seconds are only known shortly before the end
  const timeLeft = remaining === null
    ? t('session.unknown')
    : remaining < 120
      ? formatClock(remaining)
      : t('session.minutes', { count: Math.floor(remaining / 60) })

  const changeAppearance = (value: Appearance) => {
    setAppearance(value)
    applyTheme(value === 'system' ? undefined : value)
  }

  const extend = async () => {
    setBusy('refresh')
    if (!(await refresh())) toast(t('session.extendFailed'), { tone: 'crit' })
    setBusy(null)
  }

  const changeLanguage = async (language: string) => {
    if (language === locale || busy) return
    setBusy('language')
    try {
      const res = await fetch('/api/auth/change-language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language }),
      })
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      if (!res.ok) throw new Error(`change-language responded with ${res.status}`)
      // A full navigation so that the new cookies apply
      window.location.href = window.location.pathname
    } catch (error) {
      console.error('Language change error:', error)
      toast(t('menu.languageFailed'), { tone: 'crit' })
      setBusy(null)
    }
  }

  const signOut = async () => {
    setBusy('logout')
    try {
      await logout()
    } catch (error) {
      console.error('Logout failed:', error)
      toast(t('menu.logoutFailed'), { tone: 'crit' })
      setBusy(null)
    }
  }

  return (
    <div
      ref={wrapper}
      className="relative flex-none"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.preventDefault()
        close()
      }}
      onBlur={(event) => {
        // Tabbing out closes; a null target is a click, handled above
        const next = event.relatedTarget
        if (next && !event.currentTarget.contains(next)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        aria-label={username ? t('menu.openFor', { name: username }) : t('menu.title')}
        className="grid h-11 w-11 place-items-center rounded-full bg-up2 text-body font-medium min-[600px]:h-[38px] min-[600px]:w-[38px]"
      >
        {username ? username.charAt(0).toUpperCase() : <User aria-hidden className="h-4 w-4" />}
      </button>

      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label={t('menu.title')}
          tabIndex={-1}
          className="absolute right-0 top-[calc(100%+8px)] z-40 flex outline-none max-h-[calc(100dvh-160px)] w-[min(300px,calc(100vw-32px))] flex-col gap-4 overflow-y-auto rounded-card bg-up p-4 shadow-[0_24px_60px_-20px_var(--scrim),inset_0_0_0_1px_var(--edge)]"
        >
          <div>
            <p className="truncate font-medium">{username ?? t('menu.unknownUser')}</p>
            {role && <p className="text-side text-mut">{t(`roles.${role}`)}</p>}
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="text-side text-mut">
              {t('session.remaining')}
              <span className="block text-body tabular-nums text-ink">{timeLeft}</span>
            </p>
            <Button busy={busy === 'refresh'} onClick={() => void extend()}>{t('session.extend')}</Button>
          </div>

          <div className="flex flex-col gap-1.5">
            <p aria-hidden className="text-side text-mut">{t('appearance.label')}</p>
            <Segmented<Appearance>
              label={t('appearance.label')}
              full
              value={appearance}
              onChange={changeAppearance}
              options={[
                { value: 'light', label: t('appearance.light') },
                { value: 'dark', label: t('appearance.dark') },
                { value: 'system', label: t('appearance.system') },
              ]}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <p aria-hidden className="text-side text-mut">{t('menu.language')}</p>
            <Segmented<string>
              label={t('menu.language')}
              full
              value={locale}
              onChange={(value) => void changeLanguage(value)}
              options={locales.map((value) => ({ value, label: LANGUAGE_NAMES[value] ?? value }))}
            />
          </div>

          <div className="flex flex-col gap-1 border-t border-edge pt-3">
            {mayChange(role) && (
              <Button
                variant="ghost"
                icon={Plus}
                full
                onClick={() => {
                  // Focus first: the dialog returns it to where it was
                  close()
                  onAddMachine()
                }}
              >
                {t('menu.addMachine')}
              </Button>
            )}
            <Button variant="ghost" icon={LogOut} full busy={busy === 'logout'} onClick={() => void signOut()}>
              {t('menu.logout')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
