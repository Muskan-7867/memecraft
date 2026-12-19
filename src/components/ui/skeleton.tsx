import { cn } from '#/lib/utils'

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-zinc-200/80 dark:bg-zinc-800/80', className)}
      {...props}
    />
  )
}

export function MemeCardSkeleton() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-5 w-3/4" />
      <Skeleton className="mt-3 aspect-[4/3.4] w-full rounded-xl" />
      <div className="mt-4 flex items-center gap-3">
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="h-9 w-10 rounded-full" />
        <Skeleton className="h-9 w-10 rounded-full" />
        <Skeleton className="ml-auto h-9 w-10 rounded-full" />
      </div>
    </div>
  )
}
