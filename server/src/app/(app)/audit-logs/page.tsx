'use client'

import { Suspense } from 'react'
import { useTranslations } from 'next-intl'
import { Lock } from 'lucide-react'
import AuditLog from '@/components/audit/AuditLog'
import AuditSkeleton from '@/components/audit/AuditSkeleton'
import { useSession } from '@/components/SessionProvider'
import EmptyState from '@/components/ui/EmptyState'

export default function AuditLogsPage() {
  const t = useTranslations('auditLogs')
  const { role } = useSession()

  if (role === null) {
    return <div className="mt-6"><AuditSkeleton /></div>
  }
  if (role !== 'admin') {
    return (
      <div className="mt-6">
        <EmptyState heading icon={Lock} title={t('forbidden.title')} text={t('forbidden.text')} />
      </div>
    )
  }
  return (
    <Suspense fallback={<div className="mt-6"><AuditSkeleton /></div>}>
      <AuditLog />
    </Suspense>
  )
}
