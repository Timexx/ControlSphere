import { useTranslations } from 'next-intl'

/** Debian and Ubuntu build the kernel from source packages nobody knows by name. */
const KERNEL_SOURCE = /^linux(-signed(-[a-z0-9]+)?)?$/

export function sourceName(name: string, kernel: string): string {
  return KERNEL_SOURCE.test(name) ? kernel : name
}

export function useSourceName() {
  const kernel = useTranslations('machineSecurity')('kernelName')
  return (name: string) => sourceName(name, kernel)
}
