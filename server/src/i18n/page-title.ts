import type { Metadata } from 'next'
import de from '@/messages/de'
import en from '@/messages/en'
import { resolveRequestLocale } from './request-locale'

/** `generateMetadata` for a page whose own file is a client component. */
export const pageTitle = (pick: (messages: typeof en) => string) => async (): Promise<Metadata> => ({
  // A title of a layout in between would end a template of the root layout
  title: { absolute: `${pick((await resolveRequestLocale()) === 'de' ? (de as typeof en) : en)} · ControlSphere` },
})
