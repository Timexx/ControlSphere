import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hashPassword, issueSessionCookie } from '@/lib/auth'
import { isAllowedPassword } from '@/lib/password-rule'

/** Any number that no other advisory lock uses */
const SETUP_LOCK = 7301001

const alreadyDone = () => NextResponse.json({ error: 'Setup already completed' }, { status: 400 })

export async function POST(request: Request) {
  try {
    const body: { username?: unknown; password?: unknown } | null = await request.json().catch(() => null)
    const { username, password } = body ?? {}

    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string') {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 })
    }
    if (!isAllowedPassword(password)) {
      return NextResponse.json({ error: 'Password must be between 8 and 128 characters', code: 'password_rule' }, { status: 400 })
    }
    // Before hashing, which is expensive and open to everybody here
    if (await prisma.user.count()) return alreadyDone()
    const hashedPassword = await hashPassword(password)

    // Two requests at the same time must not both become the first admin
    const user = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SETUP_LOCK}::bigint)`
      if (await tx.user.count()) return null
      return tx.user.create({ data: { username, password: hashedPassword, role: 'admin' } })
    })
    if (!user) return alreadyDone()

    // Auto login after setup
    await issueSessionCookie(user, request)

    return NextResponse.json({ success: true, language: user.language })
  } catch (error) {
    console.error('Setup error:', error)
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    )
  }
}
