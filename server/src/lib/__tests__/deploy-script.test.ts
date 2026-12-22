import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/** Runs the real deploy.sh; everything that would touch the machine is a stand-in in PATH. */
const REPO = path.resolve(__dirname, '../../../..')
const describeLinux = process.platform === 'linux' ? describe : describe.skip

describeLinux('deploy.sh', () => {
  let dir: string
  let server: string

  const stub = (name: string, body: string) =>
    fs.writeFileSync(path.join(dir, 'bin', name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 })
  const read = (file: string) => fs.readFileSync(path.join(server, file), 'utf8').trim()
  const deploy = (...args: string[]) => {
    const run = spawnSync('bash', [path.join(dir, 'repo/scripts/deploy.sh'), '--health-timeout', '1', ...args], {
      env: {
        ...process.env,
        PATH: `${dir}/bin:${process.env.PATH}`,
        CS_SERVICE: 'none.service',
        CS_STATUS_FILE: path.join(dir, 'status.json'),
        STUBS: dir,
      },
    })
    const calls = path.join(dir, 'systemctl')
    return { exit: run.status, systemctl: fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n') : [] }
  }
  const phase = () => JSON.parse(fs.readFileSync(path.join(dir, 'status.json'), 'utf8')).phase

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-deploy-'))
    server = path.join(dir, 'repo/server')
    for (const folder of ['bin', 'repo/scripts', 'repo/server/scripts', 'repo/server/.next', 'repo/server/node_modules']) {
      fs.mkdirSync(path.join(dir, folder), { recursive: true })
    }
    for (const file of ['deploy.sh', 'update-status.sh']) {
      fs.copyFileSync(path.join(REPO, 'scripts', file), path.join(dir, 'repo/scripts', file))
    }
    fs.writeFileSync(path.join(server, 'scripts/build-agents-if-needed.sh'), '')
    fs.writeFileSync(path.join(server, 'package-lock.json'), '{}')
    fs.writeFileSync(path.join(server, '.next/BUILD_ID'), 'old')
    stub('git', 'case "$*" in *rev-parse*) echo new-sha ;; esac')
    stub('npx', '')
    stub('npm', 'mkdir -p "$NEXT_DIST_DIR"; echo new > "$NEXT_DIST_DIR/BUILD_ID"; echo > "$NEXT_DIST_DIR/custom-server.js"')
    stub('sudo', '[ "$2" = -l ] || echo "$3" >> "$STUBS/systemctl"')
    // Healthy as long as the named build is in place
    stub('curl', `grep -qE "\${HEALTHY:-new}" "${server}/.next/BUILD_ID"`)
  })

  afterEach(() => {
    delete process.env.HEALTHY
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('puts the new build in place and keeps the previous one', () => {
    expect(deploy()).toEqual({ exit: 0, systemctl: ['stop', 'start'] })
    expect([read('.next/BUILD_ID'), read('.next/BUILD_SHA'), read('.next-prev/BUILD_ID')]).toEqual(['new', 'new-sha', 'old'])
    expect(phase()).toBe('health_check')
  })

  it('does not touch the service if the build fails', () => {
    stub('npm', 'exit 1')
    expect(deploy()).toEqual({ exit: 1, systemctl: [] })
    expect(read('.next/BUILD_ID')).toBe('old')
  })

  it('goes back if the new build does not start', () => {
    process.env.HEALTHY = 'old'
    expect(deploy()).toEqual({ exit: 3, systemctl: ['stop', 'start', 'stop', 'start'] })
    expect([read('.next/BUILD_ID'), read('.next-failed/BUILD_ID')]).toEqual(['old', 'new'])
  })

  it('says so if nothing starts any more', () => {
    process.env.HEALTHY = 'none'
    expect(deploy().exit).toBe(4)
    expect(read('.next/BUILD_ID')).toBe('old')
  })
})
