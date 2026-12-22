import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'

type EventGroupRow = {
  type: string
  severity: string
  messagePrefix: string
  count: number
  latestCreatedAt: Date
  latestStatus: string
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'read')
  if (!guard.ok) return guard.response

  try {
    const groups = await prisma.$queryRaw<EventGroupRow[]>`
      select type, severity, btrim(split_part(message,':',1)) as "messagePrefix", count(*)::int as count, max("createdAt") as "latestCreatedAt", (array_agg(status order by "createdAt" desc))[1] as "latestStatus" from "SecurityEvent" where "machineId" = ${id} group by 1,2,3 order by 5 desc limit 200
    `
    return NextResponse.json({ groups })
  } catch (error) {
    console.error('Error fetching VM security event groups:', error)
    return NextResponse.json({ error: 'Failed to fetch security event groups' }, { status: 500 })
  }
}
