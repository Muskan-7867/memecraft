import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '#/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-brand-600 text-white',
        secondary: 'border-transparent bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
        outline: 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300',
        pop: 'border-transparent bg-pop-500/15 text-brand-800 dark:text-pop-400',
        success: 'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
        danger: 'border-transparent bg-red-500/15 text-red-600 dark:text-red-400',
      },
    },
    defaultVariants: { variant: 'secondary' },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
