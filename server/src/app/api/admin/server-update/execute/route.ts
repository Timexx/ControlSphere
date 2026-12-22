import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getSession } from '@/lib/auth'
import { guardRole } from '@/lib/route-guards'
import { createAuditEntry } from '@/lib/audit'
import { hasStepUp, STEP_UP_REQUIRED } from '@/lib/session-state'
import { updateChecker } from '@/lib/update-checker'

const PATH_UNIT = '/etc/systemd/system/controlsphere-update.path'
const PICKUP_LIMIT_MS = 10_000
const PICKUP_POLL_MS = 250

const refuse = (status: number, code: string, error: string, fixCommand?: string) =>
  NextResponse.json({ error, code, fixCommand }, { status })

/**
 * Asks controlsphere-update.path for an update by creating a file. The server
 * cannot start the update itself: it runs with NoNewPrivileges, and the restart
 * would end every process it has started.
 */
export async function POST() {
  const guard = await guardRole('admin')
  if (!guard.ok) return guard.response
  const { user } = guard
  if (!hasStepUp(user.id, (await getSession())?.sid)) {
    return refuse(403, STEP_UP_REQUIRED, 'Password confirmation required')
  }

  const { installDir } = updateChecker
  if (process.platform !== 'linux' || !fs.existsSync(path.join(installDir, 'update-system.sh'))) {
    return refuse(404, 'not_supported', 'This installation cannot update itself')
  }
  const installCommand = `sudo bash ${installDir}/scripts/install-service.sh`
  if (!fs.existsSync(PATH_UNIT)) {
    return refuse(409, 'setup_needed', 'controlsphere-update.path is not installed', `${installCommand} --update-only`)
  }

  // Asked now, the cache may be hours old
  const { unpublished, failed } = await updateChecker.checkForUpdates(true)
  if (failed) return refuse(409, 'check_failed', 'GitHub did not answer')
  if (unpublished) return refuse(409, 'unpublished', 'The running version was not found on GitHub')

  await createAuditEntry({
    action: 'SERVER_UPDATE_STARTED',
    userId: user.id,
    severity: 'critical',
    details: { triggeredBy: user.username },
  })

  const requestFile = path.join(installDir, 'logs', 'update-request')
  try {
    fs.writeFileSync(requestFile, '')
  } catch (error) {
    console.error('[server-update] Cannot write the request:', error)
    return refuse(409, 'read_only', 'The service cannot write to its directory', installCommand)
  }

  // The service deletes the file when it starts
  for (const end = Date.now() + PICKUP_LIMIT_MS; Date.now() < end;) {
    await new Promise((resolve) => setTimeout(resolve, PICKUP_POLL_MS))
    if (!fs.existsSync(requestFile)) return NextResponse.json({ status: 'started' }, { status: 202 })
  }
  // Not picked up: it must not start an update hours later
  fs.rmSync(requestFile, { force: true })
  return refuse(503, 'not_started', 'The update service did not react')
}
