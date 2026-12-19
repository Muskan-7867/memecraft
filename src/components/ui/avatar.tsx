import { cn, initials } from '#/lib/utils'

interface AvatarProps {
  src?: string | null
  name: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const sizes = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
}

export function Avatar({ src, name, size = 'md', className }: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={`${name}'s avatar`}
        loading="lazy"
        className={cn('rounded-full object-cover ring-1 ring-zinc-200 dark:ring-zinc-700', sizes[size], className)}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 font-bold text-white ring-1 ring-white/20',
        sizes[size],
        className,
      )}
    >
      {initials(name) || '?'}
    </span>
  )
}
