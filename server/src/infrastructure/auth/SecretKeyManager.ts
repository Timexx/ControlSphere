import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import { ILogger } from '../../types/logger'

export interface ISecretKeyManager {
  ensureJWTSecret(): Promise<string>
}

/**
 * Provides JWT_SECRET. A new one is generated only if there is none at all
 * (first start). An existing value is never replaced: it also decrypts the
 * stored machine keys and the SMTP password, so a new one would lock out all
 * agents. If it is unusable, the start fails with a clear message instead.
 */
export class SecretKeyManager implements ISecretKeyManager {
  private readonly minLength = 32
  private readonly secretByteSize = 64

  constructor(private readonly envPath: string, private readonly logger: ILogger) {}

  async ensureJWTSecret(): Promise<string> {
    const existing = process.env.JWT_SECRET || (await this.readSecretFromEnv())
    if (!existing) return this.generateAndPersist()

    if (existing.length < this.minLength) {
      throw new Error(
        `JWT_SECRET is shorter than ${this.minLength} characters. It is not replaced automatically, ` +
        'because stored machine keys are encrypted with it. Restore the original value in server/.env.'
      )
    }
    // Session handling reads it from the environment
    process.env.JWT_SECRET = existing
    return existing
  }

  private async readSecretFromEnv(): Promise<string | null> {
    try {
      const content = await fs.readFile(this.envPath, 'utf8')
      const match = content.match(/^JWT_SECRET\s*=\s*(.*)$/m)
      return match ? match[1].trim().replace(/^(["'])(.*)\1$/, '$2') || null : null
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      // Unreadable is not the same as missing: generating now could overwrite it
      throw new Error(`Cannot read ${this.envPath}: ${(error as Error).message}`)
    }
  }

  private async generateAndPersist(): Promise<string> {
    const secret = crypto.randomBytes(this.secretByteSize).toString('base64')
    await fs.mkdir(path.dirname(this.envPath), { recursive: true })

    let content = ''
    try {
      content = await fs.readFile(this.envPath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    const lines = content.split(/\r?\n/).filter((line) => !/^JWT_SECRET\s*=/.test(line))
    lines.push(`JWT_SECRET=${secret}`)
    await fs.writeFile(this.envPath, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 })

    process.env.JWT_SECRET = secret
    this.logger.info('JwtSecretGenerated')
    return secret
  }
}
