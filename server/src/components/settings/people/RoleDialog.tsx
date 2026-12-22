'use client'

import { useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import type { UserRole } from '@/lib/authorization'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import type { Person } from './people'
import RolePicker from './RolePicker'

type Props = { person: Person; onClose(): void; onPick(role: UserRole): void }

export default function RoleDialog({ person, onClose, onPick }: Props) {
  const t = useTranslations('userManagement')
  const [role, setRole] = useState<UserRole>(person.role)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (role !== person.role) onPick(role)
  }

  return (
    <Dialog open onClose={onClose} title={t('role.title', { username: person.username })}>
      <form onSubmit={submit} className="grid gap-[18px]">
        <RolePicker value={role} onChange={setRole} />
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onClose}>{t('cancel')}</Button>
          <Button size="lg" type="submit" variant="primary" disabled={role === person.role}>{t('role.next')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
