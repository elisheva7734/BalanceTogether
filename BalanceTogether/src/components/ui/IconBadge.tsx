import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

/** Rounded square holding an icon — used in cards and headers. */
export function IconBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700',
        className,
      )}
    >
      {children}
    </span>
  )
}
