'use client'

import ErrorScreen from '@/components/error/ErrorScreen'

export default function AppError(props: { error: Error & { digest?: string }; reset(): void }) {
  return <ErrorScreen {...props} />
}
