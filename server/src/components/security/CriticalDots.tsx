'use client'

import { useTranslations } from 'next-intl'
import type { SecuritySources } from '@/types/overview'
import { kernelCritical } from './situation'

/** Beyond this the dots are no longer readable as single gaps. */
const MAX_DOTS = 1500

/** One dot for each critical vulnerability an update closes. */
export default function CriticalDots({ found }: { found: SecuritySources }) {
  const t = useTranslations('security.dots')
  const total = found.critical
  if (total === 0 || total > MAX_DOTS) return null
  const kernel = kernelCritical(found.sources)
  const inKernel = Math.min(kernel.count, total)

  return (
    <div className="mb-5">
      <div role="img" aria-label={t('label', { count: total })} className="flex flex-wrap gap-1">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={`h-2 w-2 rounded-full ${index < inKernel ? 'bg-cf' : 'bg-ink'}`} />
        ))}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-mut">
        {inKernel > 0 && (
          <span>
            <span aria-hidden className="mr-[7px] inline-block h-[9px] w-[9px] rounded-full bg-cf" />
            {t(kernel.exact ? 'kernel' : 'kernelAtLeast', { count: inKernel })}
          </span>
        )}
        {total > inKernel && (
          <span>
            <span aria-hidden className="mr-[7px] inline-block h-[9px] w-[9px] rounded-full bg-ink" />
            {t('other', { count: total - inKernel })}
          </span>
        )}
        <span>{t('explanation')}</span>
      </p>
    </div>
  )
}
