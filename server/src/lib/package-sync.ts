import type { Prisma, PrismaClient } from '@prisma/client'

/** Stores the packages an agent reported, writing only what has changed. */

const UPDATE_CHUNK = 50
const CREATE_CHUNK = 500

export interface PackageFields {
  name: string
  arch: string
  version: string
  sourceName: string | null
  sourceVersion: string | null
  manager: string | null
  status: string
}

export interface PackagePlan {
  create: PackageFields[]
  update: Array<{ id: string; data: PackageFields }>
  remove: string[]
}

const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)

export function readPackages(reported: unknown[]): PackageFields[] {
  const byKey = new Map<string, PackageFields>()
  for (const raw of reported) {
    const pkg = raw as Record<string, unknown> | null
    const name = text(pkg?.name)
    const version = text(pkg?.version)
    if (!pkg || !name || !version) continue
    const arch = text(pkg.arch) ?? ''
    byKey.set(JSON.stringify([name, arch]), {
      name,
      arch,
      version,
      sourceName: text(pkg.sourceName),
      sourceVersion: text(pkg.sourceVersion),
      manager: text(pkg.manager),
      status: text(pkg.status) ?? 'installed',
    })
  }
  return [...byKey.values()]
}

const FIELDS = ['name', 'arch', 'version', 'sourceName', 'sourceVersion', 'manager', 'status'] as const

export function planPackages(existing: Array<PackageFields & { id: string }>, reported: PackageFields[]): PackagePlan {
  const plan: PackagePlan = { create: [], update: [], remove: [] }
  const exact = new Map(existing.map((p) => [JSON.stringify([p.name, p.arch]), p]))
  // Older agents send no architecture; their rows are taken over, not replaced
  const byName = new Map<string, Array<PackageFields & { id: string }>>()
  for (const p of existing) byName.set(p.name, [...(byName.get(p.name) ?? []), p])

  const used = new Set<string>()
  const open: PackageFields[] = []
  const settle = (row: PackageFields & { id: string }, pkg: PackageFields) => {
    used.add(row.id)
    if (FIELDS.some((field) => row[field] !== pkg[field])) plan.update.push({ id: row.id, data: pkg })
  }
  for (const pkg of reported) {
    const row = exact.get(JSON.stringify([pkg.name, pkg.arch]))
    if (row) settle(row, pkg)
    else open.push(pkg)
  }
  for (const pkg of open) {
    const row = byName.get(pkg.name)?.find((p) => !used.has(p.id) && (!p.arch || !pkg.arch))
    if (row) settle(row, pkg)
    else plan.create.push(pkg)
  }
  plan.remove = existing.filter((p) => !used.has(p.id)).map((p) => p.id)
  return plan
}

export async function syncPackages(
  prisma: PrismaClient,
  machineId: string,
  scanId: string,
  reported: PackageFields[],
): Promise<PackagePlan> {
  const existing = await prisma.vMPackage.findMany({
    where: { machineId },
    select: { id: true, name: true, arch: true, version: true, sourceName: true, sourceVersion: true, manager: true, status: true },
  })
  const plan = planPackages(existing, reported)
  const seen = { lastSeen: new Date(), scanId }

  const writes: Prisma.PrismaPromise<unknown>[] = []
  if (plan.remove.length) writes.push(prisma.vMPackage.deleteMany({ where: { id: { in: plan.remove } } }))
  for (const { id, data } of plan.update) writes.push(prisma.vMPackage.update({ where: { id }, data: { ...data, ...seen } }))
  for (let i = 0; i < plan.create.length; i += CREATE_CHUNK) {
    writes.push(prisma.vMPackage.createMany({
      data: plan.create.slice(i, i + CREATE_CHUNK).map((pkg) => ({ ...pkg, ...seen, machineId })),
      skipDuplicates: true,
    }))
  }
  for (let i = 0; i < writes.length; i += UPDATE_CHUNK) await prisma.$transaction(writes.slice(i, i + UPDATE_CHUNK))
  return plan
}
