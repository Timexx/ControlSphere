import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { prisma } from '@/lib/prisma'
import { hashPassword, issueSessionCookie, verifyPassword } from '@/lib/auth'
import { createAuditEntry, AuditActions } from '@/lib/audit'
import { beginAttempt, recordSuccess } from '@/lib/login-throttle'
import { clientIp } from '@/lib/client-ip'

// Unknown users are checked against this hash, so the answer takes as long as
// for existing ones and does not reveal which accounts exist.
const dummyHash = hashPassword(randomBytes(16).toString('hex'))

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const username = body?.username
    const password = body?.password

    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 })
    }

    const ip = clientIp(request)
    const attempt = beginAttempt(ip, username)
    if (!attempt.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts', code: 'too_many_attempts', retryAfterSeconds: attempt.retryAfterSeconds },
        { status: 429, headers: { 'Retry-After': String(attempt.retryAfterSeconds) } }
      )
    }

    const user = await prisma.user.findUnique({ where: { username } })
    const isValid = await verifyPassword(password, user?.password ?? (await dummyHash))

    if (!user || !isValid) {
      await createAuditEntry({
        action: AuditActions.LOGIN_FAILED,
        userId: user?.id ?? null,
        severity: 'warn',
        // Unknown names are not recorded: people type passwords into this field
        details: { ip, reason: user ? 'wrong_password' : 'unknown_user', ...(user ? { username: user.username } : {}) },
      })
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
    }

    recordSuccess(ip, username)

    // Only told to someone who knows the password
    if (!user.active) {
      await createAuditEntry({
        action: AuditActions.USER_LOGIN_BLOCKED,
        userId: user.id,
        severity: 'warn',
        details: { reason: 'Account deactivated', username: user.username, ip },
      })
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    await issueSessionCookie(user, request)
    await createAuditEntry({
      action: AuditActions.LOGIN,
      userId: user.id,
      severity: 'info',
      details: { username: user.username, ip },
    })

    return NextResponse.json({ success: true, language: user.language })
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
