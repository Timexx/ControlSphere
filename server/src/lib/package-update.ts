/**
 * Builds the command that installs updates from package names in the database.
 * The names come from the machine itself, so each one is checked: nothing in
 * them may be read as an option or by the shell.
 * Relative imports only (loaded by the custom server).
 */

export interface UpdatablePackage {
  name: string
  manager: string | null
}

export const PACKAGE_UPDATE_TIMEOUT_SECONDS = 3600

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9.+_:@~-]*$/

/**
 * No questions: keep changed configuration files, wait for a running apt
 * instead of failing, and only list services that need a restart (restarting
 * the agent would kill this very update).
 */
const APT_ENV = 'export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l UCF_FORCE_CONFFOLD=1'
const APT = 'apt-get -y -o DPkg::Lock::Timeout=300'
const APT_KEEP = '-o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold'

type Builder = { all: string | null; some: (names: string[]) => string }

const BUILDERS: Record<string, Builder> = {
  apt: {
    all: `${APT_ENV}; ${APT} update && ${APT} ${APT_KEEP} upgrade`,
    some: (names) => `${APT_ENV}; ${APT} ${APT_KEEP} install --only-upgrade ${names.join(' ')}`,
  },
  dnf: { all: 'dnf -y upgrade', some: (names) => `dnf -y upgrade ${names.join(' ')}` },
  yum: { all: 'yum -y update', some: (names) => `yum -y update ${names.join(' ')}` },
  apk: { all: 'apk upgrade', some: (names) => `apk add --upgrade ${names.join(' ')}` },
  pacman: { all: 'pacman -Syu --noconfirm', some: (names) => `pacman -S --noconfirm ${names.join(' ')}` },
  winget: {
    all: 'winget upgrade --all --silent --accept-package-agreements --accept-source-agreements',
    some: (names) => names
      .map((n) => `winget upgrade --id ${n} --exact --silent --accept-package-agreements --accept-source-agreements`)
      .join('; '),
  },
  choco: { all: 'choco upgrade all -y', some: (names) => `choco upgrade ${names.join(' ')} -y` },
}

const ALIASES: Record<string, string> = { 'apt-get': 'apt', dpkg: 'apt', chocolatey: 'choco' }

/** Null if none of the packages can be updated by a command. */
export function buildPackageUpdate(packages: UpdatablePackage[], all: boolean): string | null {
  const byManager = new Map<string, string[]>()
  for (const { name, manager } of packages) {
    const key = (manager || 'apt').toLowerCase()
    const known = ALIASES[key] ?? key
    if (!Object.prototype.hasOwnProperty.call(BUILDERS, known) || !SAFE_NAME.test(name)) continue
    byManager.set(known, [...(byManager.get(known) ?? []), name])
  }
  const parts = Array.from(byManager, ([manager, names]) => {
    const builder = BUILDERS[manager]
    return all && builder.all ? builder.all : builder.some(names)
  })
  return parts.length ? parts.join('\n') : null
}
