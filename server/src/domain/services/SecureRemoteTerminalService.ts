import crypto from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import { PrismaClient } from '@prisma/client'
import { ILogger } from '../../types/logger'

/**
 * SecureRemoteTerminalService - Modular service for secure remote terminal management
 * 
 * Purpose:
 * - Centralize all terminal session lifecycle management
 * - Provide cryptographic security with HMAC, nonce, timestamp validation
 * - Enforce rate limiting and session-based ACLs
 * - Complete audit trail for compliance (ISO 27001, CREST)
 * - Reusable for execute_command, scans, and future operations
 * 
 * ISO 27001 Mapping:
 * - A.14.2.1: Input validation via HMAC + schema
 * - A.14.1.2: Authentication via session tokens
 * - A.12.4.1: Audit logging of all operations
 * - A.12.6.1: Replay protection via nonce+timestamp
 * - A.13.1.3: Session-based ACLs
 */

export interface SessionToken {
  sessionId: string
  userId: string
  machineId: string
  issuedAt: number
  expiresAt: number
  capabilities: string[]
  signature: string
}

export type AgentMessageType =
  | 'terminal_input'
  | 'terminal_resize'
  | 'terminal_close'
  | 'execute_command'
  | 'cancel_command'
  | 'update_agent'
  | 'spawn_shell'
  | 'trigger_scan'

export interface SecureMessage {
  type: string
  data: {
    sessionId: string
    machineId: string
    payload: string // MUST be JSON string to match agent's json.RawMessage expectation
    nonce: string
    timestamp: string
    hmac: string
  }
}

export interface ValidationResult {
  valid: boolean
  reason?: string
}

/** Terminal sessions end this long after the last input, */
export const TERMINAL_IDLE_SECONDS = 15 * 60
/** and never last longer than this. */
export const TERMINAL_MAX_SECONDS = 8 * 3600
/** Input waiting for the rate limit; more than a large paste. */
const MAX_WAITING_INPUT = 1024 * 1024
const INPUT_RETRY_MS = 50

/** The agent's side of an open terminal. */
interface AgentLink {
  /** Machine key, kept for the session so that a keystroke needs no database. */
  secret: string
  /** False if the agent is not connected. */
  send: (wireType: string, data: SecureMessage['data']) => boolean
  isConnected: () => boolean
  waiting: string
  timer?: NodeJS.Timeout
}

export type InputResult = 'ok' | 'not_found' | 'agent_offline' | 'overflow'

interface RateLimitBucket {
  sessionId: string
  tokensAvailable: number
  lastRefillAt: number
  exceededCount: number
}

export class SecureRemoteTerminalService {
  private activeSessions: Map<string, SessionToken> = new Map()
  private agentLinks: Map<string, AgentLink> = new Map()
  private rateLimitBuckets: Map<string, RateLimitBucket> = new Map()
  private recentNonces: Map<string, Set<string>> = new Map() // Per-machine nonce history

  private readonly RATE_LIMIT_TOKENS = 100 // messages per second
  private readonly RATE_LIMIT_BURST = 20 // allowed burst
  private readonly NONCE_HISTORY_SIZE = 10000 // recent nonces to track
  private readonly CLOCK_SKEW_TOLERANCE = 60 // seconds

  /** Told when a session has expired; it is still open at that time. */
  onSessionExpired: (sessionId: string, reason: 'idle' | 'max_age') => void = (id) => void this.endSession(id)

  private readonly serverSecret: string

  constructor(
    private readonly prisma: PrismaClient,
    private readonly logger: ILogger
  ) {
    const serverSecret = process.env.SESSION_TOKEN_SECRET
    if (!serverSecret || serverSecret.length < 32) {
      throw new Error(
        'SESSION_TOKEN_SECRET is missing or shorter than 32 characters. ' +
        'Add it to server/.env, e.g. SESSION_TOKEN_SECRET=$(openssl rand -hex 32)'
      )
    }
    this.serverSecret = serverSecret

    // Periodically clean up expired sessions and old nonces
    setInterval(() => this.cleanupExpiredData(), 30000).unref?.()
  }

  /**
   * Issue a new session token for a remote terminal operation
   * ISO 27001 A.14.1.2: Authentication checkpoint
   *
   * @param userId - Web client user ID (for ACL)
   * @param machineId - Target machine
   * @param capabilities - Operations allowed in this session
   * @returns SessionToken with signature
   * @throws Error if user has no access to machine
   */
  async issueSessionToken(
    userId: string,
    machineId: string,
    capabilities: string[] = ['spawn', 'input', 'resize']
  ): Promise<SessionToken> {
    await this.requireMachineAccess(userId, machineId)

    const sessionId = uuidv4()
    const now = Math.floor(Date.now() / 1000)
    const expiresAt = now + TERMINAL_IDLE_SECONDS

    const token: SessionToken = {
      sessionId,
      userId,
      machineId,
      issuedAt: now,
      expiresAt,
      capabilities,
      signature: '' // Will be populated below
    }

    token.signature = this.signToken(token)

    // Store session (for audit trail and cleanup)
    this.activeSessions.set(sessionId, token)
    this.rateLimitBuckets.set(sessionId, {
      sessionId,
      tokensAvailable: this.RATE_LIMIT_TOKENS,
      lastRefillAt: now,
      exceededCount: 0
    })

    // Audit: Session started
    this.logger.info('TerminalSessionStarted', {
      sessionId,
      userId,
      machineId,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      capabilities
    })

    // Store to database for audit trail
    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'SHELL_OPEN',
          eventType: 'terminal_session_start',
          userId,
          machineId,
          details: JSON.stringify({
            sessionId,
            capabilities,
            expiresAt
          })
        }
      })
    } catch (error) {
      this.logger.error('AuditLogFailed', { error: (error as Error).message })
    }

    return token
  }

  /**
   * Token for a single command or update: nothing to keep, and not a shell in
   * the audit log.
   */
  async issueCommandToken(userId: string, machineId: string, capability: string): Promise<SessionToken> {
    await this.requireMachineAccess(userId, machineId)
    const now = Math.floor(Date.now() / 1000)
    const token: SessionToken = {
      sessionId: uuidv4(), userId, machineId, issuedAt: now, expiresAt: now + 60, capabilities: [capability], signature: '',
    }
    token.signature = this.signToken(token)
    return token
  }

  /** Jobs run as `system`; their targets were authorized when they were created. */
  private async requireMachineAccess(userId: string, machineId: string): Promise<void> {
    if (userId === 'system' || (await this.validateUserMachineAccess(userId, machineId))) return
    this.logger.warn('SessionTokenRejected', { reason: 'User has no access to machine', userId, machineId })
    throw new Error('Unauthorized: No access to this machine')
  }

  private signToken(token: SessionToken): string {
    const { sessionId, userId, machineId, issuedAt, expiresAt, capabilities } = token
    return crypto
      .createHmac('sha256', this.serverSecret)
      .update(JSON.stringify({ sessionId, userId, machineId, issuedAt, expiresAt, capabilities }))
      .digest('hex')
  }

  /**
   * Validate a session token
   * ISO 27001 A.14.1.2: Ongoing authentication validation
   *
   * @param token - Session token to validate
   * @returns true if valid, false if expired/invalid
   */
  async validateSessionToken(token: SessionToken): Promise<boolean> {
    const now = Math.floor(Date.now() / 1000)

    // Check expiry
    if (token.expiresAt <= now) {
      this.logger.warn('SessionTokenExpired', {
        sessionId: token.sessionId,
        userId: token.userId,
        expiresAt: token.expiresAt
      })
      return false
    }

    // Check signature (detect tampering)
    if (!this.timingSafeEqual(token.signature, this.signToken(token))) {
      this.logger.warn('SessionTokenTampering', {
        sessionId: token.sessionId,
        userId: token.userId
      })
      return false
    }

    return true
  }

  /**
   * Retrieve session token from active sessions (for validation)
   */
  getSessionToken(sessionId: string): SessionToken | null {
    return this.activeSessions.get(sessionId) || null
  }

  /** Connects a session with its agent; needed before input can be sent. */
  attachAgent(sessionId: string, link: Pick<AgentLink, 'secret' | 'send' | 'isConnected'>): void {
    this.agentLinks.set(sessionId, { ...link, waiting: '' })
  }

  /**
   * Send keystrokes in the order they were typed. Above the rate limit they
   * are collected and sent together, never dropped.
   */
  sendInput(sessionId: string, data: string): InputResult {
    const token = this.activeSessions.get(sessionId)
    const link = this.agentLinks.get(sessionId)
    if (!token || !link) return 'not_found'
    if (!link.isConnected()) return 'agent_offline'
    if (link.waiting.length + data.length > MAX_WAITING_INPUT) return 'overflow'

    const now = Math.floor(Date.now() / 1000)
    token.expiresAt = Math.min(now + TERMINAL_IDLE_SECONDS, token.issuedAt + TERMINAL_MAX_SECONDS)
    token.signature = this.signToken(token)

    link.waiting += data
    if (!link.timer) this.flushInput(sessionId, false)
    return 'ok'
  }

  private flushInput(sessionId: string, force: boolean): void {
    const link = this.agentLinks.get(sessionId)
    const token = this.activeSessions.get(sessionId)
    if (!link || !token) return
    clearTimeout(link.timer)
    link.timer = undefined
    if (!link.waiting) return
    if (!force && !this.takeRateToken(sessionId)) {
      link.timer = setTimeout(() => this.flushInput(sessionId, false), INPUT_RETRY_MS)
      return
    }
    const data = link.waiting
    link.waiting = ''
    link.send('terminal_stdin', this.signMessage(token, 'terminal_input', { data }, link.secret).data)
  }

  /** Send a resize or close; input typed before it goes out first. */
  sendToAgent(sessionId: string, type: 'terminal_resize' | 'terminal_close', payload: Record<string, unknown>): InputResult {
    const token = this.activeSessions.get(sessionId)
    const link = this.agentLinks.get(sessionId)
    if (!token || !link) return 'not_found'
    if (!link.isConnected()) return 'agent_offline'
    if (type === 'terminal_close') this.flushInput(sessionId, true)
    return link.send(type, this.signMessage(token, type, payload, link.secret).data) ? 'ok' : 'agent_offline'
  }

  /**
   * Sign a message for an agent with its key, a nonce and the time.
   * The agent checks type, sessionId, machineId, payload, nonce and timestamp
   * in exactly this order; the payload travels as a JSON string.
   *
   * ISO 27001 A.14.2.1: Message integrity and authenticity
   * ISO 27001 A.12.6.1: Protection against replay attacks
   */
  signMessage(
    target: Pick<SessionToken, 'sessionId' | 'machineId'>,
    type: AgentMessageType,
    payload: Record<string, unknown>,
    agentSecret: string
  ): SecureMessage {
    const { sessionId, machineId } = target
    const nonce = crypto.randomBytes(16).toString('hex')
    const timestamp = new Date().toISOString()
    const body = JSON.stringify(payload)
    const hmac = crypto
      .createHmac('sha256', agentSecret)
      .update(JSON.stringify({ type, sessionId, machineId, payload: body, nonce, timestamp }))
      .digest('hex')
    return { type, data: { sessionId, machineId, payload: body, nonce, timestamp, hmac } }
  }

  /**
   * Validate secure message (HMAC, timestamp, nonce, replay protection)
   * Called on agent side (or here for server-to-server validation)
   *
   * ISO 27001 A.12.6.1: Prevention of replay attacks
   * ISO 27001 A.14.2.1: Input validation
   */
  async validateSecureMessage(
    message: SecureMessage,
    machineId: string,
    agentSecret: string
  ): Promise<ValidationResult> {
    const now = Date.now()

    // 1. Validate timestamp (max 60 seconds old)
    try {
      const msgTs = new Date(message.data.timestamp).getTime()
      if (Math.abs(now - msgTs) > this.CLOCK_SKEW_TOLERANCE * 1000) {
        this.logger.warn('SecureMessageTimestampOutOfRange', {
          machineId,
          clockSkew: Math.abs(now - msgTs) / 1000
        })
        return { valid: false, reason: 'Timestamp outside acceptable range' }
      }
    } catch (e) {
      return { valid: false, reason: 'Invalid timestamp format' }
    }

    // 2. Validate nonce (replay protection)
    if (!this.recentNonces.has(machineId)) {
      this.recentNonces.set(machineId, new Set())
    }
    const nonces = this.recentNonces.get(machineId)!
    if (nonces.has(message.data.nonce)) {
      this.logger.warn('SecureMessageReplayDetected', {
        machineId,
        sessionId: message.data.sessionId,
        nonce: message.data.nonce.substring(0, 8)
      })
      return { valid: false, reason: 'Replay detected: nonce already used' }
    }

    // 3. Validate HMAC
    // Reconstruct the exact payload string that was signed
    // Agent has payload as string and will sign with it
    const msgToSign = JSON.stringify({
      type: message.type,
      sessionId: message.data.sessionId,
      machineId: message.data.machineId,
      payload: message.data.payload, // This is already a string from transport
      nonce: message.data.nonce,
      timestamp: message.data.timestamp
    })
    const expectedHmac = crypto
      .createHmac('sha256', agentSecret)
      .update(msgToSign)
      .digest('hex')

    if (!this.timingSafeEqual(message.data.hmac, expectedHmac)) {
      this.logger.warn('SecureMessageHmacValidationFailed', {
        machineId,
        sessionId: message.data.sessionId
      })
      return { valid: false, reason: 'HMAC validation failed' }
    }

    // 4. Record nonce
    nonces.add(message.data.nonce)
    if (nonces.size > this.NONCE_HISTORY_SIZE) {
      // Remove oldest entries (FIFO)
      const arr = Array.from(nonces)
      for (let i = 0; i < 1000; i++) {
        nonces.delete(arr[i])
      }
    }

    return { valid: true }
  }

  /**
   * Check and enforce rate limiting per session
   * ISO 27001 A.12.6.1: Protection against DoS attacks
   *
   * @returns true if message is allowed, false if rate limit exceeded
   */
  takeRateToken(sessionId: string): boolean {
    let bucket = this.rateLimitBuckets.get(sessionId)
    if (!bucket) {
      bucket = {
        sessionId,
        tokensAvailable: this.RATE_LIMIT_TOKENS,
        lastRefillAt: Math.floor(Date.now() / 1000),
        exceededCount: 0
      }
      this.rateLimitBuckets.set(sessionId, bucket)
    }

    const now = Math.floor(Date.now() / 1000)
    const timeSinceLastRefill = now - bucket.lastRefillAt

    // Refill tokens (1 token per 1/100th of a second = 100 tokens/sec)
    const tokensToAdd = timeSinceLastRefill * this.RATE_LIMIT_TOKENS
    bucket.tokensAvailable = Math.min(
      bucket.tokensAvailable + tokensToAdd,
      this.RATE_LIMIT_TOKENS + this.RATE_LIMIT_BURST
    )
    bucket.lastRefillAt = now

    // Try to consume token
    if (bucket.tokensAvailable >= 1) {
      bucket.tokensAvailable -= 1
      return true
    } else {
      bucket.exceededCount += 1

      // Alert if rate limit hit multiple times
      if (bucket.exceededCount % 10 === 0) {
        this.logger.warn('RateLimitExceeded', {
          sessionId,
          count: bucket.exceededCount
        })
      }

      return false
    }
  }

  /**
   * End a terminal session (on close)
   * ISO 27001 A.12.4.1: Audit logging of session lifecycle
   */
  async endSession(sessionId: string, reason?: string): Promise<void> {
    const token = this.activeSessions.get(sessionId)
    if (!token) return
    this.activeSessions.delete(sessionId)
    this.rateLimitBuckets.delete(sessionId)
    clearTimeout(this.agentLinks.get(sessionId)?.timer)
    this.agentLinks.delete(sessionId)

    const now = Math.floor(Date.now() / 1000)
    const duration = now - token.issuedAt

    this.logger.info('TerminalSessionEnded', {
      sessionId,
      userId: token.userId,
      machineId: token.machineId,
      durationSeconds: duration
    })

    // Audit log
    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'SHELL_CLOSE',
          eventType: 'terminal_session_end',
          userId: token.userId,
          machineId: token.machineId,
          details: JSON.stringify({
            sessionId,
            duration,
            ...(reason ? { reason } : {})
          })
        }
      })
    } catch (error) {
      this.logger.error('AuditLogFailed', { error: (error as Error).message })
    }
  }

  /**
   * Get session info (for debugging/monitoring)
   */
  getSessionInfo(sessionId: string): SessionToken | null {
    return this.activeSessions.get(sessionId) || null
  }

  /**
   * Get rate limit info (for monitoring)
   */
  getRateLimitInfo(sessionId: string): RateLimitBucket | null {
    return this.rateLimitBuckets.get(sessionId) || null
  }

  /**
   * Get all active sessions (admin/monitoring)
   */
  getActiveSessions(): SessionToken[] {
    return Array.from(this.activeSessions.values())
  }

  /**
   * Helper: Validate user has access to machine
   * ISO 27001 A.13.1.3: Data isolation and access control
   */
  private async validateUserMachineAccess(userId: string, machineId: string): Promise<boolean> {
    try {
      // Use relative imports — @/ aliases don't resolve in the custom server (ts-node) context
      const { canAccessMachine } = await import('../../lib/authorization')
      
      // Fetch user role from DB
      const { prisma } = await import('../../lib/prisma')
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, active: true },
      })

      if (!user || !user.active) return false

      // Viewers cannot access terminals at all
      if (user.role === 'viewer') {
        this.logger.warn('TerminalAccessDenied', {
          reason: 'Viewer role cannot access terminals',
          userId,
          machineId,
        })
        return false
      }

      return canAccessMachine(userId, user.role as any, machineId)
    } catch (error) {
      this.logger.error('validateUserMachineAccess failed', { userId, machineId, error })
      return false
    }
  }

  /**
   * Helper: Timing-safe string comparison (prevent timing attacks)
   * ISO 27001 A.14.2.5: Secure cryptographic operations
   */
  private timingSafeEqual(a: string, b: string): boolean {
    try {
      return crypto.timingSafeEqual(
        Buffer.from(a, 'hex'),
        Buffer.from(b, 'hex')
      )
    } catch {
      return false
    }
  }

  /**
   * Periodic cleanup of expired data
   * ISO 27001 A.13.2.1: Management of removable media and disposal
   */
  private cleanupExpiredData(): void {
    const now = Math.floor(Date.now() / 1000)

    // Remove expired sessions
    for (const [sessionId, token] of this.activeSessions) {
      if (token.expiresAt <= now) {
        this.onSessionExpired(sessionId, now - token.issuedAt >= TERMINAL_MAX_SECONDS ? 'max_age' : 'idle')
      }
    }

    // Clear old nonces (keep size bounded)
    for (const [machineId, nonces] of this.recentNonces) {
      if (nonces.size > this.NONCE_HISTORY_SIZE) {
        if (nonces.size > this.NONCE_HISTORY_SIZE * 2) {
          this.recentNonces.set(machineId, new Set())
        }
      }
    }

    this.logger.debug('CleanupExpiredData', {
      activeSessions: this.activeSessions.size,
      rateLimitBuckets: this.rateLimitBuckets.size,
      recentNonces: this.recentNonces.size
    })
  }
}
