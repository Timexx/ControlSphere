'use client'

import { useTranslations } from 'next-intl'
import {
  Eye, History, KeyRound, LogIn, LogOut, Server, ShieldCheck, TerminalSquare, Trash2, Users,
} from 'lucide-react'
import type { UserRole } from '@/lib/authorization'
import ConfirmDialog, { type Fact } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { request } from '@/lib/request'
import type { Person } from './people'
import { jsonBody, useErrorText } from './useErrorText'

export type Confirmation =
  | { kind: 'role'; person: Person; role: UserRole }
  | { kind: 'lock' | 'unlock' | 'delete' | 'reset'; person: Person }

type Props = {
  confirmation: Confirmation
  onClose(): void
  onChanged(): void
  onPassword(username: string, password: string): void
}

export default function PersonConfirm({ confirmation, onClose, onChanged, onPassword }: Props) {
  const t = useTranslations('userManagement')
  const toast = useToast()
  const errorText = useErrorText()
  const { kind, person } = confirmation
  const { username } = person
  const url = `/api/admin/users/${person.id}`

  const roleFacts = (role: UserRole): Fact[] => {
    if (role === 'admin') {
      return [
        { icon: Server, text: t('facts.admin.machines') },
        { icon: Users, text: t('facts.admin.people') },
        { icon: LogIn, text: t('facts.admin.relogin') },
      ]
    }
    const facts: Fact[] = []
    if (person.role === 'admin') facts.push({ icon: Users, text: t('facts.demote') }, { icon: Server, text: t('facts.onlyAssigned') })
    if (role === 'user') facts.push({ icon: TerminalSquare, text: t('facts.user') })
    else facts.push({ icon: Eye, text: t('facts.viewer') }, { icon: TerminalSquare, text: t('facts.terminals') })
    return facts
  }

  const facts: Fact[] =
    confirmation.kind === 'role' ? roleFacts(confirmation.role)
    : kind === 'lock' ? [
      { icon: LogOut, text: t('facts.signedOut') },
      { icon: TerminalSquare, text: t('facts.terminals') },
      { icon: History, text: t('facts.lockKeeps') },
    ]
    : kind === 'unlock' ? [{ icon: LogIn, text: t('facts.unlock') }]
    : kind === 'delete' ? [
      { icon: LogOut, text: t('facts.signedOut') },
      { icon: TerminalSquare, text: t('facts.terminals') },
      { icon: Trash2, text: t('facts.deleted') },
      { icon: History, text: t('facts.deleteKeeps') },
    ]
    : [
      { icon: KeyRound, text: t('facts.oldPassword') },
      { icon: Eye, text: t('facts.newPassword') },
      { icon: ShieldCheck, text: t('facts.staysSignedIn') },
    ]

  const run = async () => {
    try {
      if (confirmation.kind === 'reset') {
        const data = await request<{ generatedPassword: string }>(`${url}/reset-password`, { method: 'POST' })
        onPassword(username, data.generatedPassword)
        return
      }
      if (confirmation.kind === 'delete') await request(url, { method: 'DELETE' })
      else {
        const body = confirmation.kind === 'role' ? { role: confirmation.role } : { active: confirmation.kind === 'unlock' }
        await request(url, jsonBody('PATCH', body))
      }
    } catch (reason) {
      throw new Error(errorText(reason))
    }
    toast(t(`done.${confirmation.kind}`, { username }), { tone: 'ok' })
    onChanged()
  }

  const values = { username, role: confirmation.kind === 'role' ? t(`roles.${confirmation.role}`) : '' }

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={run}
      title={t(`confirm.${kind}.title`, values)}
      confirmLabel={t(`confirm.${kind}.label`)}
      facts={facts}
      danger={kind === 'lock' || kind === 'delete' || (confirmation.kind === 'role' && confirmation.role === 'admin')}
      requireText={kind === 'delete' ? username : undefined}
    />
  )
}
