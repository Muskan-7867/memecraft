import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '#/lib/utils'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('animate-spin', className)} aria-hidden />
}

/**
 * Centered spinner + label for slow loads. Renders nothing until `delayMs`
 * has elapsed, so fast responses never flash a spinner — it only appears
 * when loading is actually taking time.
 */
export function DelayedLoader({
  label = 'Loading templates…',
  delayMs = 400,
  className,
}: {
  label?: string
  delayMs?: number
  className?: string
}) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(t)
  }, [delayMs])

  if (!show) return null

  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        'flex items-center justify-center gap-2 py-6 text-sm font-medium text-zinc-500 dark:text-zinc-400',
        className,
      )}
    >
      <Spinner className="size-5" />
      {label}
    </div>
  )
}
