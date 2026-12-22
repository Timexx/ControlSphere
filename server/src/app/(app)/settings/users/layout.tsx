import type { ReactNode } from 'react'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.settings.nav.people)

export default function PeopleLayout({ children }: { children: ReactNode }) {
  return children
}
