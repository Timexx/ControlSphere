'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { KeyRound, Lock, Server, ShieldCheck, Trash2, Unlock } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Disclosure from '@/components/ui/Disclosure'
import { allowedActions, type Person } from './people'

export type PersonAction = 'role' | 'machines' | 'password' | 'lock' | 'unlock' | 'delete'

type Props = {
  person: Person
  ownName: string
  open: boolean
  onToggle(): void
  onAction(action: PersonAction): void
}

export default function PersonRow({ person, ownName, open, onToggle, onAction }: Props) {
  const t = useTranslations('userManagement')
  const format = useFormatter()
  const may = allowedActions(person, ownName)

  return (
    <Disclosure
      open={open}
      onToggle={onToggle}
      head={
        <>
          <b className="min-w-0 font-medium [overflow-wrap:anywhere]">{person.username}</b>
          {may.self && <Badge>{t('you')}</Badge>}
          {!person.active && <Badge tone="warn">{t('locked')}</Badge>}
        </>
      }
      aside={t(`roles.${person.role}`)}
      below={
        <span className="block text-side tabular-nums text-mut">
          {person.lastLoginAt
            ? t('lastLogin', { date: format.dateTime(new Date(person.lastLoginAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }) })
            : t('neverSignedIn')}
        </span>
      }
    >
      <p className="max-w-[68ch] text-mut">{t(`roleDescriptions.${person.role}`)}</p>
      <p className="tabular-nums">
        {person.role === 'admin' ? t('allMachines') : t('assigned', { count: person._count.machineAccess })}
      </p>
      <div className="flex flex-wrap gap-2">
        {may.role && <Button icon={ShieldCheck} onClick={() => onAction('role')}>{t('actions.role')}</Button>}
        {may.machines && <Button icon={Server} onClick={() => onAction('machines')}>{t('actions.machines')}</Button>}
        <Button icon={KeyRound} onClick={() => onAction('password')}>
          {t(may.self ? 'actions.ownPassword' : 'actions.reset')}
        </Button>
        {may.lock && (
          <Button icon={person.active ? Lock : Unlock} onClick={() => onAction(person.active ? 'lock' : 'unlock')}>
            {t(person.active ? 'actions.lock' : 'actions.unlock')}
          </Button>
        )}
        {may.remove && <Button icon={Trash2} onClick={() => onAction('delete')}>{t('actions.delete')}</Button>}
      </div>
      {may.self && <p className="max-w-[68ch] text-side text-mut">{t('selfHint')}</p>}
    </Disclosure>
  )
}
