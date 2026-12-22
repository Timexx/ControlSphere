'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { UserPlus, Users } from 'lucide-react'
import { useSession } from '@/components/SessionProvider'
import CreatePersonDialog from '@/components/settings/people/CreatePersonDialog'
import MachinesDialog from '@/components/settings/people/MachinesDialog'
import OwnPasswordDialog from '@/components/settings/people/OwnPasswordDialog'
import PasswordOnceDialog from '@/components/settings/people/PasswordOnceDialog'
import { countPeople, ROLES, sortPeople, type Person } from '@/components/settings/people/people'
import PersonConfirm, { type Confirmation } from '@/components/settings/people/PersonConfirm'
import PersonRow, { type PersonAction } from '@/components/settings/people/PersonRow'
import RoleDialog from '@/components/settings/people/RoleDialog'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import PageHeading from '@/components/ui/PageHeading'
import RowList from '@/components/ui/RowList'
import Skeleton from '@/components/ui/Skeleton'
import { useLoad } from '@/hooks/useLoad'

type Open =
  | { kind: 'create' }
  | { kind: 'pickRole' | 'machines' | 'ownPassword'; person: Person }
  | Confirmation

export default function PeoplePage() {
  const t = useTranslations('userManagement')
  const { username: ownName } = useSession()
  const [version, setVersion] = useState(0)
  const users = useLoad<{ users: Person[] }>('/api/admin/users', version)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Open | null>(null)
  // Separate from the dialog: the confirmation closes itself after it has handed over the password
  const [handout, setHandout] = useState<{ username: string; password: string } | null>(null)

  // Without the own name, actions on oneself could not be told apart
  if (!users.data || ownName === null) {
    return (
      <div className="mt-6">
        {users.failed ? (
          <ErrorState text={t('failed')} onRetry={users.retry} />
        ) : (
          <div role="status" aria-label={t('loading')} className="grid gap-3.5">
            <Skeleton className="h-16" />
            <Skeleton className="h-64" />
          </div>
        )}
      </div>
    )
  }

  const people = sortPeople(users.data.users, ownName)
  const count = countPeople(people)
  const reload = () => setVersion((value) => value + 1)
  const close = () => setDialog(null)

  const act = (person: Person, action: PersonAction) => {
    if (action === 'role') setDialog({ kind: 'pickRole', person })
    else if (action === 'machines') setDialog({ kind: 'machines', person })
    else if (action === 'password') setDialog({ kind: person.username === ownName ? 'ownPassword' : 'reset', person })
    else setDialog({ kind: action, person })
  }

  return (
    <>
      <PageHeading
        title={t('heading.title', { count: count.active })}
        detail={count.locked > 0 ? t('heading.locked', { count: count.locked }) : t('heading.admins', { count: count.admins })}
      />
      {users.failed && <ErrorState text={t('failed')} onRetry={users.retry} />}
      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card
          title={t('list')}
          aside={<Button icon={UserPlus} onClick={() => setDialog({ kind: 'create' })}>{t('add')}</Button>}
        >
          {people.length === 0 ? (
            <EmptyState icon={Users} title={t('empty')} />
          ) : (
            <RowList>
              {people.map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  ownName={ownName}
                  open={expanded === person.id}
                  onToggle={() => setExpanded((id) => (id === person.id ? null : person.id))}
                  onAction={(action) => act(person, action)}
                />
              ))}
            </RowList>
          )}
        </Card>
        <Card title={t('rolesTitle')}>
          <dl className="grid gap-3">
            {ROLES.map((role) => (
              <div key={role}>
                <dt className="text-body font-medium">{t(`roles.${role}`)}</dt>
                <dd className="text-side text-mut">{t(`roleDescriptions.${role}`)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      {dialog?.kind === 'create' && (
        <CreatePersonDialog
          onClose={close}
          onCreated={(username, password) => {
            close()
            setHandout({ username, password })
            reload()
          }}
        />
      )}
      {dialog?.kind === 'pickRole' && (
        <RoleDialog person={dialog.person} onClose={close} onPick={(role) => setDialog({ kind: 'role', person: dialog.person, role })} />
      )}
      {dialog?.kind === 'machines' && (
        <MachinesDialog
          person={dialog.person}
          onClose={close}
          onSaved={() => {
            close()
            reload()
          }}
        />
      )}
      {dialog?.kind === 'ownPassword' && <OwnPasswordDialog userId={dialog.person.id} onClose={close} />}
      {dialog && (dialog.kind === 'role' || dialog.kind === 'lock' || dialog.kind === 'unlock' || dialog.kind === 'delete' || dialog.kind === 'reset') && (
        <PersonConfirm
          confirmation={dialog}
          onClose={close}
          onChanged={reload}
          onPassword={(username, password) => setHandout({ username, password })}
        />
      )}
      {handout && <PasswordOnceDialog {...handout} onClose={() => setHandout(null)} />}
    </>
  )
}
