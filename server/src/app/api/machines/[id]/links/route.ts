import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { guardMachineAccess } from '@/lib/route-guards'

/** Links are opened with a click, so nothing but web addresses (no javascript:, no file:). */
function parseWebUrl(input: unknown): string | null {
  const text = typeof input === 'string' ? input.trim() : ''
  if (!text) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'write')
  if (!guard.ok) return guard.response
  try {
    const body = await request.json()
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const url = parseWebUrl(body.url)
    const description = typeof body.description === 'string'
      ? body.description.trim() || null
      : null

    if (!title || !body.url) {
      return NextResponse.json(
        { error: 'Titel und URL sind erforderlich' },
        { status: 400 }
      )
    }

    const machine = await prisma.machine.findUnique({
      where: { id },
      select: { id: true }
    })

    if (!machine) {
      return NextResponse.json(
        { error: 'Machine not found' },
        { status: 404 }
      )
    }

    if (!url) return NextResponse.json({ error: 'Ungültige URL' }, { status: 400 })

    const link = await prisma.machineLink.create({
      data: {
        machineId: machine.id,
        title,
        url,
        description,
      }
    })

    return NextResponse.json({ link })
  } catch (error) {
    console.error('Error creating machine link:', error)
    return NextResponse.json(
      { error: 'Failed to create link' },
      { status: 500 }
    )
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'write')
  if (!guard.ok) return guard.response
  try {
    const body = await request.json().catch(() => null)
    const linkId = typeof body?.linkId === 'string' ? body.linkId : ''
    const title = typeof body?.title === 'string' ? body.title.trim() : ''
    const url = parseWebUrl(body?.url)
    if (!linkId || !title) {
      return NextResponse.json({ error: 'Titel und URL sind erforderlich' }, { status: 400 })
    }
    if (!url) return NextResponse.json({ error: 'Ungültige URL' }, { status: 400 })

    // The machine is part of the condition: the access check above only covers this one
    const { count } = await prisma.machineLink.updateMany({ where: { id: linkId, machineId: id }, data: { title, url } })
    if (count === 0) return NextResponse.json({ error: 'Link not found' }, { status: 404 })

    return NextResponse.json({ link: await prisma.machineLink.findUnique({ where: { id: linkId } }) })
  } catch (error) {
    console.error('Error updating machine link:', error)
    return NextResponse.json({ error: 'Failed to update link' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const guard = await guardMachineAccess(id, 'write')
  if (!guard.ok) return guard.response
  try {
    const body = await request.json()
    const linkId = typeof body.linkId === 'string' ? body.linkId : ''

    if (!linkId) {
      return NextResponse.json(
        { error: 'Link ID is required' },
        { status: 400 }
      )
    }

    const link = await prisma.machineLink.findFirst({
      where: {
        id: linkId,
        machineId: id
      },
      select: { id: true }
    })

    if (!link) {
      return NextResponse.json(
        { error: 'Link not found' },
        { status: 404 }
      )
    }

    await prisma.machineLink.delete({
      where: { id: link.id }
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting machine link:', error)
    return NextResponse.json(
      { error: 'Failed to delete link' },
      { status: 500 }
    )
  }
}
