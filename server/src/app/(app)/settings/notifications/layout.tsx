import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.settings.nav.notifications)

export default function NotificationsLayout({ children }: { children: ReactNode }) {
  return children
}
