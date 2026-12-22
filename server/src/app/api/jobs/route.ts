import { NextRequest, NextResponse } from 'next/server'
import { orchestrator } from '@/lib/orchestrator'
import { getSession } from '@/lib/auth'
import { createAuditEntry, AuditActions } from '@/lib/audit'
import { canAccessMachine } from '@/lib/authorization'
import { hasStepUp, STEP_UP_REQUIRED } from '@/lib/session-state'

class TargetsDeniedError extends Error {
  constructor(readonly machineIds: string[]) {
    super('No access to some target machines')
  }
}

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getSession()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const role = (session.user as any).role || 'user'
    if (role === 'viewer') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    // Admins see all jobs; users see only their own
    const jobs = await orchestrator.listJobs(50, role === 'admin' ? null : session.user.id)
    return NextResponse.json({ jobs })
  } catch (error) {
    console.error('Error fetching jobs:', error)
    return NextResponse.json({ error: 'Failed to fetch jobs' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const session = await getSession()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (session.user.role === 'viewer') {
      return NextResponse.json({ error: 'Forbidden: Viewers cannot create jobs' }, { status: 403 })
    }

    const command = (body.command || '').trim()
    const targetType = body.targetType || 'adhoc'
    const machineIds: string[] = Array.isArray(body.machineIds) ? body.machineIds : []

    if (!command) {
      return NextResponse.json({ error: 'Command is required' }, { status: 400 })
    }

    if (targetType === 'adhoc' && machineIds.length === 0 && !body.dryRun) {
      return NextResponse.json({ error: 'Select at least one machine' }, { status: 400 })
    }

    // A dry run only lists machines; running a command needs a fresh password
    if (!body.dryRun && !hasStepUp(session.user.id, session.sid)) {
      await createAuditEntry({
        action: AuditActions.STEP_UP_REQUIRED,
        userId: session.user.id,
        severity: 'warn',
        details: { type: 'bulk_job', channel: 'api' },
      })
      return NextResponse.json({ error: 'Password confirmation required', code: STEP_UP_REQUIRED }, { status: 403 })
    }

    const { id: userId, role } = session.user
    const payload = {
      name: body.name,
      description: body.description,
      command,
      mode: body.mode,
      targetType,
      groupId: body.groupId,
      machineIds,
      dynamicQuery: body.dynamicQuery || body.query,
      strategy: body.strategy || {},
      dryRun: Boolean(body.dryRun),
      createdByUserId: userId,
      authorizeTargets: async (targets: { id: string }[]) => {
        const allowed = await Promise.all(targets.map((m) => canAccessMachine(userId, role, m.id)))
        const denied = targets.filter((_, i) => !allowed[i]).map((m) => m.id)
        if (denied.length) throw new TargetsDeniedError(denied)
      },
    }

    const result = await orchestrator.createJob(payload)

    // Audit log for bulk job creation (skip dry-run)
    if (!body.dryRun) {
      try {
        await createAuditEntry({
          action: AuditActions.BULK_JOB_CREATED,
          userId: session.user.id,
          severity: 'info',
          details: {
            jobId: result.id,
            command: payload.command,
            mode: payload.mode,
            targetType: payload.targetType,
            targetCount: result.totalTargets || machineIds.length,
          },
        })
      } catch (err) {
        console.error('Audit log failed for bulk job creation:', err)
      }
    }

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof TargetsDeniedError) {
      const session = await getSession()
      await createAuditEntry({
        action: AuditActions.MACHINE_ACCESS_DENIED,
        userId: session?.user.id,
        severity: 'warn',
        details: { type: 'bulk_job', machineIds: error.machineIds },
      })
      return NextResponse.json(
        { error: error.message, code: 'machine_access_denied', machineIds: error.machineIds },
        { status: 403 }
      )
    }
    console.error('Error creating job:', error)
    const message = error instanceof Error ? error.message : 'Failed to create job'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
