import { execFileSync, spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/** Runs the real update-system.sh in throwaway repositories, with a stand-in for deploy.sh. */
const REPO = path.resolve(__dirname, '../../../..')
const DEPLOY = `#!/usr/bin/env bash
echo "$CS_DEPLOY_LOCKED" > "$(dirname "$0")/../deployed"
exit "$(cat "$(dirname "$0")/../deploy-code" 2>/dev/null || echo 0)"
`
// flock and GNU stat
const describeLinux = process.platform === 'linux' ? describe : describe.skip

describeLinux('update-system.sh', () => {
  let dir: string
  let github: string
  let server: string

  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' }).toString().trim()
  const commit = (cwd: string, file: string, text: string) => {
    fs.writeFileSync(path.join(cwd, file), text)
    git(cwd, 'add', '-A')
    git(cwd, 'commit', '-qm', text)
    return git(cwd, 'rev-parse', 'HEAD')
  }
  const update = (repo = github) => {
    const run = spawnSync('bash', [path.join(server, 'update-system.sh')], { env: { ...process.env, CS_UPDATE_REPO: repo } })
    const status = JSON.parse(fs.readFileSync(path.join(server, 'logs/update-status.json'), 'utf8'))
    return { exit: run.status, phase: status.phase, code: status.code, message: status.message }
  }
  const head = () => git(server, 'rev-parse', 'HEAD')
  const deployed = () => fs.existsSync(path.join(server, 'deployed'))

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-update-'))
    github = path.join(dir, 'github')
    server = path.join(dir, 'server-copy')
    fs.mkdirSync(path.join(github, 'scripts'), { recursive: true })
    for (const file of ['update-system.sh', 'scripts/update-status.sh', 'scripts/log-helper.sh']) {
      fs.copyFileSync(path.join(REPO, file), path.join(github, file))
    }
    fs.writeFileSync(path.join(github, 'scripts/deploy.sh'), DEPLOY)
    fs.writeFileSync(path.join(github, '.gitignore'), 'logs/\ndeployed\ndeploy-code\nserver/\n')
    git(github, 'init', '-qb', 'main')
    commit(github, 'a.txt', 'one')
    git(dir, 'clone', '-q', github, server)
    fs.mkdirSync(path.join(server, 'server/.next'), { recursive: true })
    fs.writeFileSync(path.join(server, 'server/.next/BUILD_SHA'), head())
  })

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('moves forward and deploys under its own lock', () => {
    const newest = commit(github, 'a.txt', 'two')
    expect(update()).toMatchObject({ exit: 0, phase: 'completed' })
    expect(head()).toBe(newest)
    expect(fs.readFileSync(path.join(server, 'deployed'), 'utf8')).toBe('1\n')
  })

  it('does nothing if the newest version is running', () => {
    expect(update()).toMatchObject({ exit: 0, phase: 'completed', message: 'Already up to date' })
    expect(deployed()).toBe(false)
  })

  it('deploys again what was loaded but never went live', () => {
    fs.writeFileSync(path.join(server, 'server/.next/BUILD_SHA'), 'older')
    expect(update()).toMatchObject({ exit: 0, phase: 'completed' })
    expect(deployed()).toBe(true)
  })

  it('keeps commits that are not on GitHub', () => {
    const own = commit(server, 'b.txt', 'own')
    fs.writeFileSync(path.join(server, 'server/.next/BUILD_SHA'), own)
    expect(update()).toMatchObject({ exit: 0, phase: 'completed' })
    expect(head()).toBe(own)

    commit(github, 'a.txt', 'two')
    expect(update()).toMatchObject({ exit: 1, phase: 'failed', code: 'diverged' })
    expect(head()).toBe(own)
    expect(deployed()).toBe(false)
  })

  it('keeps changed files, and only stops for those in the way', () => {
    const before = head()
    commit(github, 'a.txt', 'two')
    fs.writeFileSync(path.join(server, 'a.txt'), 'my "own" text')
    fs.writeFileSync(path.join(server, 'untracked.txt'), 'mine')
    expect(update()).toEqual({ exit: 1, phase: 'failed', code: 'local_changes', message: 'Changed files in the way: a.txt' })
    expect(head()).toBe(before)
    expect(fs.readFileSync(path.join(server, 'a.txt'), 'utf8')).toBe('my "own" text')

    git(server, 'checkout', 'a.txt')
    expect(update()).toMatchObject({ exit: 0 })
    expect(fs.readFileSync(path.join(server, 'untracked.txt'), 'utf8')).toBe('mine')
    expect(git(server, 'stash', 'list')).toBe('')
  })

  it.each([[1, 'build_failed'], [3, 'rolled_back'], [4, 'down']])('reports exit code %i of deploy.sh as %s', (exit, code) => {
    fs.writeFileSync(path.join(server, 'deploy-code'), String(exit))
    commit(github, 'a.txt', 'two')
    expect(update()).toMatchObject({ exit: 1, phase: 'failed', code })
  })

  it('changes nothing if GitHub does not answer', () => {
    const before = head()
    expect(update(path.join(dir, 'missing'))).toMatchObject({ exit: 1, code: 'fetch_failed' })
    expect(head()).toBe(before)
  })
})
