import { useEffect, useRef } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ErrorIcon } from '@/icons'

/** Error for a whole action (save, delete, send). It takes focus so screen readers announce it. */
export function ActionError({
  title,
  message,
  className = 'mb-4',
}: {
  title: string
  message: string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [message])
  return (
    <Alert ref={ref} tabIndex={-1} variant="destructive" className={className}>
      <ErrorIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
