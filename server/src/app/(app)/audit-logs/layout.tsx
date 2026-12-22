import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.shell.nav.audit)

export default function AuditLayout({ children }: { children: ReactNode }) {
  return children
}
