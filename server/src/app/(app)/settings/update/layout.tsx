import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.settings.nav.update)

export default function UpdateLayout({ children }: { children: ReactNode }) {
  return children
}
