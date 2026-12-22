import type { ReactNode } from 'react'
import SettingsFrame from '@/components/settings/SettingsFrame'
import { pageTitle } from '@/i18n/page-title'

export const generateMetadata = pageTitle((messages) => messages.shell.nav.system)

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsFrame>{children}</SettingsFrame>
}
