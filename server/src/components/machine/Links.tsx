'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowUpRight, Check, Pencil, Plus } from 'lucide-react'
import { useToast } from '@/components/ui/Toast'
import LinkDialog from './LinkDialog'
import { linkHost, linkSuggestions, normalizeLinkUrl } from './link-name'
import { createLink, deleteLink, saveLink, type LinkValues } from './links-api'
import type { Machine, MachineLink, UpdateMachine } from './types'

const chip =
  'inline-flex h-11 max-w-full items-center gap-2 rounded-control px-3 text-body min-[600px]:h-10 ring-1 ring-inset ring-edge hover:bg-up hover:ring-mut'
const quiet = 'inline-flex h-11 items-center gap-2 rounded-control px-3 text-body text-mut min-[600px]:h-10 hover:bg-up hover:text-ink'

interface Props {
  machine: Machine
  canWrite: boolean
  update: UpdateMachine
}

export default function Links({ machine, canWrite, update }: Props) {
  const t = useTranslations('machinePage.links')
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [dialog, setDialog] = useState<{ link: MachineLink | null } | null>(null)
  const links = machine.links
  const editMode = canWrite && editing && links.length > 0

  const insert = (link: MachineLink) => update((m) => ({ ...m, links: [link, ...m.links] }))

  const save = async (values: LinkValues) => {
    const current = dialog?.link
    if (current) {
      const saved = await saveLink(machine.id, current.id, values)
      update((m) => ({ ...m, links: m.links.map((l) => (l.id === current.id ? saved : l)) }))
    } else {
      insert(await createLink(machine.id, values))
    }
  }

  const remove = async (link: MachineLink) => {
    await deleteLink(machine.id, link.id)
    update((m) => ({ ...m, links: m.links.filter((l) => l.id !== link.id) }))
    if (links.length === 1) setEditing(false)
    toast(t('removed', { name: link.title }), {
      action: {
        label: t('undo'),
        onClick: () => {
          createLink(machine.id, { title: link.title, url: link.url, description: link.description })
            .then(insert)
            .catch(() => toast(t('undoFailed'), { tone: 'crit' }))
        },
      },
    })
  }

  if (!canWrite && !links.length) return null

  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {links.map((link) => {
        const safe = normalizeLinkUrl(link.url)
        const content = (
          <>
            {editMode
              ? <Pencil aria-hidden className="h-4 w-4 shrink-0 text-mut" />
              : <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-mut" />}
            <span className="whitespace-nowrap font-medium">{link.title}</span>
            <span className="hidden truncate text-side text-mut page-md:inline">{linkHost(link.url)}</span>
          </>
        )
        if (editMode) {
          return (
            <button key={link.id} type="button" className={chip} aria-label={t('editOne', { name: link.title })} onClick={() => setDialog({ link })}>
              {content}
            </button>
          )
        }
        return (
          <a key={link.id} className={chip} title={link.description || link.url} href={safe ?? undefined} target="_blank" rel="noopener noreferrer">
            {content}
          </a>
        )
      })}
      {editMode && (
        <button type="button" className={quiet} onClick={() => setEditing(false)}>
          <Check aria-hidden className="h-4 w-4" />
          {t('done')}
        </button>
      )}
      {canWrite && !editMode && (
        <>
          <button type="button" className={quiet} onClick={() => setDialog({ link: null })}>
            <Plus aria-hidden className="h-4 w-4" />
            {links.length ? t('add') : t('addFirst')}
          </button>
          {links.length > 0 && (
            <button type="button" className={quiet} aria-label={t('edit')} title={t('edit')} onClick={() => setEditing(true)}>
              <Pencil aria-hidden className="h-4 w-4" />
            </button>
          )}
        </>
      )}
      {dialog && (
        <LinkDialog
          hostname={machine.hostname}
          link={dialog.link}
          suggestions={dialog.link ? [] : linkSuggestions(machine.ports, machine, links.map((l) => l.url))}
          onSave={save}
          onRemove={remove}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
