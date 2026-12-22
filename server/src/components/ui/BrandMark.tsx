/** The logo. Same drawing as public/favicon.svg; its colours stay the same in both themes. */
export default function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" rx="16" fill="#dcdfe4" />
      <path
        d="M8 34H18L21.5 30L25 34H26.5L32 13L38.5 51L43 34H56"
        fill="none"
        stroke="#121317"
        strokeWidth="3.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
