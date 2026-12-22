'use client'

import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRealtime } from '@/components/RealtimeProvider'
import { useSession } from '@/components/SessionProvider'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { logout } from './logout'

const CONNECTION_NOTICE_MS = 3000
const EXPIRY_WARNING_S = 60

function ConnectionNotice() {
  const t = useTranslations('shell')
  const { connected } = useRealtime()
  const [lost, setLost] = useState(false)

  // A page load or a short interruption is not worth a notice
  useEffect(() => {
    if (connected) {
      setLost(false)
      return
    }
    const timer = setTimeout(() => setLost(true), CONNECTION_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [connected])

  return (
    <div role="status">
      {lost && (
        <div className="mt-3.5 flex items-center gap-3 rounded-[14px] bg-critbg px-4 py-3 text-[14.5px]">
          <WifiOff aria-hidden className="h-5 w-5 flex-none text-crit" />
          <p>
            <b className="font-medium">{t('connection.lost')}</b> {t('connection.lostHint')}
          </p>
        </div>
      )}
    </div>
  )
}

function ExpiryDialog() {
  const t = useTranslations('shell')
  const toast = useToast()
  const { remaining, refresh } = useSession()
  const [dismissed, setDismissed] = useState(false)
  const [busy, setBusy] = useState<'extend' | 'logout' | null>(null)
  const expiring = remaining !== null && remaining > 0 && remaining <= EXPIRY_WARNING_S

  useEffect(() => {
    if (remaining !== null && remaining > EXPIRY_WARNING_S) setDismissed(false)
  }, [remaining])

  const extend = async () => {
    setBusy('extend')
    if (!(await refresh())) toast(t('session.extendFailed'), { tone: 'crit' })
    setBusy(null)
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
    <Dialog
      open={expiring && !dismissed}
      onClose={() => setDismissed(true)}
      title={t('expiry.title')}
      description={t('expiry.description')}
    >
      <p className="text-title tabular-nums">{t('expiry.seconds', { seconds: remaining ?? 0 })}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" busy={busy === 'logout'} disabled={busy !== null} onClick={() => void signOut()}>
          {t('menu.logout')}
        </Button>
        <Button size="lg" variant="primary" busy={busy === 'extend'} disabled={busy !== null} onClick={() => void extend()}>
          {t('session.extend')}
        </Button>
      </div>
    </Dialog>
  )
}

export default function Notices() {
  return (
    <>
      <ConnectionNotice />
      <ExpiryDialog />
    </>
  )
}
