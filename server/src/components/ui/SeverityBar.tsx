import { severitySegments } from './severity'

const fills = { critical: 'bg-cf', high: 'bg-wf', rest: 'bg-mf' }

type SeverityBarProps = { critical: number; high: number; rest: number; max: number }

export default function SeverityBar({ critical, high, rest, max }: SeverityBarProps) {
  return (
    <span aria-hidden className="flex h-2 w-full gap-0.5">
      {severitySegments(critical, high, rest, max).map((segment) => (
        <span key={segment.key} className={`rounded-[2px] ${fills[segment.key]}`} style={{ width: `${segment.width}%` }} />
      ))}
    </span>
  )
}
