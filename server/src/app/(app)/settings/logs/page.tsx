'use client'

import { useState } from 'react'
import { FileText, FileX, RefreshCw, Trash2 } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import FileList from '@/components/settings/logs/FileList'
import LogViewer from '@/components/settings/logs/LogViewer'
import type { LogFile } from '@/components/settings/logs/log-view'
import Card from '@/components/ui/Card'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import IconButton from '@/components/ui/IconButton'
import PageHeading from '@/components/ui/PageHeading'
import Skeleton from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useLoad } from '@/hooks/useLoad'
import { request } from '@/lib/request'

export default function LogsPage() {
  const t = useTranslations('serverLogs')
  const format = useFormatter()
  const toast = useToast()
  const [version, setVersion] = useState(0)
  const { data, failed, retry } = useLoad<{ files: LogFile[] }>('/api/admin/logs', version)
  const [selected, setSelected] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const reload = () => setVersion((n) => n + 1)

  if (!data) {
    return (
      <div className="mt-6">
        {failed ? (
          <ErrorState text={t('error')} onRetry={retry} />
        ) : (
          <div role="status" className="grid gap-3.5">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-64" />
          </div>
        )}
      </div>
    )
  }

  const { files } = data

  const remove = async () => {
    try {
      await request(`/api/admin/logs/${encodeURIComponent(deleting ?? '')}`, { method: 'DELETE' })
    } catch {
      throw new Error(t('deleteFailed'))
    }
    setSelected(null)
    reload()
    toast(t('deleted'), { tone: 'ok' })
  }

  return (
    <>
      <PageHeading
        title={t('heading', { count: files.length })}
        // the list comes newest first
        detail={files[0] ? t('headingDetail', { when: format.relativeTime(new Date(files[0].modifiedAt), new Date()) }) : t('headingEmpty')}
      />
      {failed && <ErrorState text={t('stale')} onRetry={retry} />}
      <div className="grid items-start gap-3.5 page-lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
        <Card title={t('files')} aside={<IconButton label={t('reloadList')} icon={RefreshCw} onClick={reload} />}>
          {files.length === 0
            ? <EmptyState icon={FileX} title={t('noFiles')} />
            : <FileList files={files} selected={selected} onSelect={setSelected} />}
        </Card>
        {selected ? (
          <LogViewer key={selected} name={selected} onDelete={() => setDeleting(selected)} />
        ) : (
          files.length > 0 && (
            <Card>
              <EmptyState icon={FileText} title={t('choose')} />
            </Card>
          )
        )}
      </div>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        title={t('deleteTitle', { name: deleting ?? '' })}
        facts={[{ icon: Trash2, text: t('deleteFact') }]}
        confirmLabel={t('delete')}
        danger
      />
    </>
  )
}
