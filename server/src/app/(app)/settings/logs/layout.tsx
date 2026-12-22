import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.settings.nav.logs)

export default function LogsLayout({ children }: { children: ReactNode }) {
  return children
}
