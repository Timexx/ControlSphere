import { cn } from '@/lib/utils'

export default function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('h-4 animate-pulse rounded-[9px] bg-up2', className)} />
}
