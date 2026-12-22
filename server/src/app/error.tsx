'use client'

import ErrorScreen from '@/components/error/ErrorScreen'

export default function RootError(props: { error: Error & { digest?: string }; reset(): void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <ErrorScreen {...props} />
    </main>
  )
}
