import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createAuditEntry } from '@/lib/audit'
import { guardRole } from '@/lib/route-guards'

export async function POST(request: NextRequest) {
  const guard = await guardRole('admin')
  if (!guard.ok) return guard.response
  try {
    const body = await request.json()
    const { sha } = body

    if (!sha || typeof sha !== 'string' || !/^[a-f0-9]{4,40}$/.test(sha)) {
      return NextResponse.json({ error: 'Invalid SHA' }, { status: 400 })
    }

    await prisma.serverConfig.upsert({
      where: { id: 'global' },
      update: { updateDismissedSha: sha },
      create: { id: 'global', updateDismissedSha: sha },
    })

    // Audit log
    await createAuditEntry({
      action: 'SERVER_UPDATE_DISMISSED',
      userId: guard.user.id,
      severity: 'info',
      details: { dismissedSha: sha },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[server-update/dismiss] Error:', error)
    return NextResponse.json({ error: 'Failed to dismiss update' }, { status: 500 })
  }
}
