import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.shell.nav.security)

export default function SecurityLayout({ children }: { children: ReactNode }) {
  return children
}
