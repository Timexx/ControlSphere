'use client'

import { useTranslations } from 'next-intl'
import Button from '@/components/ui/Button'
import CodeBlock from '@/components/ui/CodeBlock'
import DialogFrame from '@/components/ui/DialogFrame'

type Props = { username: string; password: string; onClose(): void }

/** Locked: a stray click outside must not lose the only chance to read the password. */
export default function PasswordOnceDialog({ username, password, onClose }: Props) {
  const t = useTranslations('userManagement.once')
  return (
    <DialogFrame open locked onClose={onClose} title={t('title', { username })} description={t('description')}>
      <CodeBlock text={password} label={t('password')} />
      <Button size="lg" variant="primary" full onClick={onClose}>{t('done')}</Button>
    </DialogFrame>
  )
}
