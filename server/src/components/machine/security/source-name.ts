/** Debian and Ubuntu build the kernel from source packages nobody knows by name. */
const KERNEL_SOURCE = /^linux(-signed(-[a-z0-9]+)?)?$/

export function sourceName(name: string): string {
  return KERNEL_SOURCE.test(name) ? 'Linux-Kernel' : name
}
