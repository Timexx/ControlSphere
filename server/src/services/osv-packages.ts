/** Which installed packages are looked up at OSV, and under which name. */

import { compareDebianVersions } from './debian-version'

export interface InstalledPackage {
  id: string
  name: string
  version: string
  sourceName: string | null
  sourceVersion: string | null
}

export interface SourcePackage {
  name: string
  version: string
  /** Installed package that stands for all packages built from this source */
  packageId: string
}

export interface SourceList {
  sources: SourcePackage[]
  /** Sources OSV knows nothing about */
  uncovered: string[]
  /** A newer kernel is installed, but not running yet */
  restartPending: boolean
}

// "linux" builds the kernel, "linux-signed-amd64" the signed copy of it
const KERNEL_SOURCE = /^linux(-signed-[a-z0-9]+)?$/
const KERNEL_IMAGE = /^linux-image-\d/
// Kernels built by Raspberry Pi do not follow Debian's version numbers
const FOREIGN_KERNEL = /\+rpt/

/**
 * Condenses packages to their sources. Of the kernel only the running one
 * counts: headers cannot be attacked, and old images stay installed for long.
 */
export function sourcePackages(packages: InstalledPackage[], runningKernel: string | null | undefined): SourceList {
  const groups = new Map<string, SourcePackage & { label: string }>()
  const uncovered = new Set<string>()
  const images: InstalledPackage[] = []

  for (const pkg of packages) {
    if (!pkg.sourceName) continue
    if (KERNEL_SOURCE.test(pkg.sourceName)) {
      if (KERNEL_IMAGE.test(pkg.name)) images.push(pkg)
      continue
    }
    const { sourceName: name } = pkg
    const version = pkg.sourceVersion || pkg.version
    const key = JSON.stringify([name, version])
    const best = groups.get(key)
    if (!best || (best.label !== name && (pkg.name === name || pkg.name < best.label))) {
      groups.set(key, { name, version, packageId: pkg.id, label: pkg.name })
    }
  }

  const running = images.find((image) => runningKernel && image.name === `linux-image-${runningKernel}`)
  const sources: SourcePackage[] = [...groups.values()].map(({ name, version, packageId }) => ({ name, version, packageId }))
  if (running && FOREIGN_KERNEL.test(running.version)) uncovered.add('linux')
  else if (running) sources.push({ name: 'linux', version: running.version, packageId: running.id })

  return {
    sources,
    uncovered: [...uncovered],
    restartPending: Boolean(running && images.some((image) => compareDebianVersions(image.version, running.version) > 0)),
  }
}
