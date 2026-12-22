import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { ConsoleLogger } from '../../../types/logger'
import { SecretKeyManager } from '../SecretKeyManager'

const logger = new ConsoleLogger()

describe('SecretKeyManager', () => {
  let tmpDir: string
  let envPath: string

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', '')
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'skm-'))
    envPath = path.join(tmpDir, '.env')
  })

  afterEach(() => vi.unstubAllEnvs())

  it('generates a new secret when none exists', async () => {
    const manager = new SecretKeyManager(envPath, logger)
    const secret = await manager.ensureJWTSecret()
    const fileContent = await fs.readFile(envPath, 'utf8')

    expect(secret.length).toBeGreaterThanOrEqual(32)
    expect(fileContent).toContain('JWT_SECRET=')
  })

  // JWT_SECRET also decrypts the machine keys: replacing it locks out all agents
  it('keeps an existing secret even if it happens to contain a word like "test"', async () => {
    const secret = 'xxTESTxxrootxx' + 'a1B2'.repeat(12)
    await fs.writeFile(envPath, `JWT_SECRET=${secret}\n`)
    expect(await new SecretKeyManager(envPath, logger).ensureJWTSecret()).toBe(secret)
    expect(await fs.readFile(envPath, 'utf8')).toBe(`JWT_SECRET=${secret}\n`)
  })

  it('refuses to start with a too short secret instead of replacing it', async () => {
    await fs.writeFile(envPath, 'JWT_SECRET=secret\n')
    await expect(new SecretKeyManager(envPath, logger).ensureJWTSecret()).rejects.toThrow(/JWT_SECRET/)
    expect(await fs.readFile(envPath, 'utf8')).toBe('JWT_SECRET=secret\n')
  })

  it('does not generate a secret when the file cannot be read', async () => {
    await fs.mkdir(envPath)
    await expect(new SecretKeyManager(envPath, logger).ensureJWTSecret()).rejects.toThrow(/Cannot read/)
  })
})
