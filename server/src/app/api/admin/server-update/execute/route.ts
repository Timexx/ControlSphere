import { NextRequest, NextResponse } from 'next/server'
import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { getSession } from '@/lib/auth'
import { guardRole } from '@/lib/route-guards'
import { createAuditEntry } from '@/lib/audit'
import { hasStepUp, STEP_UP_REQUIRED } from '@/lib/session-state'
import { updateChecker } from '@/lib/update-checker'

export async function POST(request: NextRequest) {
  try {
    const body: { discardLocal?: unknown } | null = await request.json().catch(() => null)

    const guard = await guardRole('admin')
    if (!guard.ok) return guard.response
    const { user } = guard
    if (!hasStepUp(user.id, (await getSession())?.sid)) {
      return NextResponse.json({ error: 'Password confirmation required', code: STEP_UP_REQUIRED }, { status: 403 })
    }

    // The script resets the working tree to the version on GitHub, or to the last
    // one it knows if GitHub does not answer. Asked now, the cache may be hours old.
    const { unpublished, failed } = await updateChecker.checkForUpdates(true)
    if ((unpublished || failed) && body?.discardLocal !== true) {
      const code = failed ? 'check_failed' : 'unpublished'
      return NextResponse.json({ error: 'The running version was not found on GitHub', code }, { status: 409 })
    }

    // Resolve paths
    const installDir = path.resolve(process.cwd(), '..')
    const scriptPath = path.join(installDir, 'update-system.sh')

    if (!fs.existsSync(scriptPath)) {
      return NextResponse.json(
        { error: 'update-system.sh not found. Is this a bare-metal installation?' },
        { status: 404 }
      )
    }

    // Check if the install directory is writable.
    // When running under systemd with ProtectSystem=strict, ReadWritePaths
    // may only cover server/ — the update script needs the full project root.
    try {
      fs.accessSync(installDir, fs.constants.W_OK)
    } catch {
      const fixCmd = `sudo sed -i 's|ReadWritePaths=.*|ReadWritePaths=${installDir}|' /etc/systemd/system/controlsphere.service && sudo systemctl daemon-reload && sudo systemctl restart controlsphere.service`
      return NextResponse.json(
        {
          error: 'readOnlyFilesystem',
          code: 'read_only',
          message: `The install directory is read-only (systemd ProtectSystem=strict). The systemd unit must allow write access to the full project directory.`,
          fixCommand: fixCmd,
        },
        { status: 409 }
      )
    }

    // Prepare log path — log-helper.sh handles the actual file creation.
    // We pass the desired path via CS_UPDATE_LOG env var so both the
    // execute route and the script agree on the same file.
    const logFileName = `update-${Date.now()}.log`
    const primaryLogsDir = path.join(installDir, 'logs')
    const fallbackLogsDir = path.join('/tmp', 'controlsphere-logs')

    // Clean old logs and runner scripts (non-critical)
    try { updateChecker.cleanOldLogs() } catch (_e) { /* non-critical */ }
    try {
      const logsFiles = fs.existsSync(primaryLogsDir) ? fs.readdirSync(primaryLogsDir) : []
      for (const f of logsFiles) {
        if (f.startsWith('.update-runner-') && f.endsWith('.sh')) {
          fs.unlinkSync(path.join(primaryLogsDir, f))
        }
      }
    } catch { /* non-critical */ }

    // Ensure the logs directory exists
    let logsDir = primaryLogsDir
    try {
      if (!fs.existsSync(primaryLogsDir)) fs.mkdirSync(primaryLogsDir, { recursive: true })
      // Test writability
      fs.accessSync(primaryLogsDir, fs.constants.W_OK)
    } catch {
      try {
        if (!fs.existsSync(fallbackLogsDir)) fs.mkdirSync(fallbackLogsDir, { recursive: true })
        logsDir = fallbackLogsDir
      } catch {
        return NextResponse.json(
          { error: 'Cannot create log directory (tried installDir/logs and /tmp/controlsphere-logs)' },
          { status: 500 }
        )
      }
    }

    const logPath = path.join(logsDir, logFileName)

    // Audit log
    await createAuditEntry({
      action: 'SERVER_UPDATE_STARTED',
      userId: user.id,
      severity: 'critical',
      details: { logPath, triggeredBy: user.username },
    })

    // Clear stale status file from a previous run so the UI doesn't
    // immediately read the old "completed" status before the new script starts.
    try {
      const statusPath = path.join(logsDir, 'update-status.json')
      if (fs.existsSync(statusPath)) fs.unlinkSync(statusPath)
    } catch { /* non-critical */ }

    // Copy script to logs/ before spawning — prevents the self-modification
    // problem where git reset --hard replaces the running script on disk.
    const runnerName = `.update-runner-${Date.now()}.sh`
    const runnerPath = path.join(logsDir, runnerName)
    try {
      fs.copyFileSync(scriptPath, runnerPath)
      fs.chmodSync(runnerPath, 0o755)
    } catch (copyErr: any) {
      return NextResponse.json(
        { error: `Cannot prepare update runner: ${copyErr.message}` },
        { status: 500 }
      )
    }

    // Spawn detached update process from the copied script.
    // log-helper.sh handles file logging via the CS_UPDATE_LOG env var.
    let child
    try {
      child = spawn('bash', [runnerPath], {
        detached: true,
        stdio: 'ignore',
        cwd: installDir,
        env: { ...process.env, CS_UPDATE_LOG: logPath, CS_INSTALL_DIR: installDir },
      })
    } catch (spawnErr: any) {
      return NextResponse.json(
        { error: `Cannot spawn update process: ${spawnErr.message}` },
        { status: 500 }
      )
    }

    child.on('error', (err) => {
      console.error('[server-update/execute] child process error:', err)
    })
    child.unref()

    return NextResponse.json(
      {
        status: 'started',
        message: 'Update process started. Server will restart shortly.',
        logPath,
      },
      { status: 202 }
    )
  } catch (error: any) {
    console.error('[server-update/execute] Error:', error)
    return NextResponse.json(
      { error: `Failed to start update: ${error?.message || String(error)}` },
      { status: 500 }
    )
  }
}
