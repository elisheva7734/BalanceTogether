import { LoaderCircle } from 'lucide-react'
import { cn } from '@/utils/cn'

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-5 animate-spin', className)} aria-hidden="true" />
}

export function PageSpinner({ label = 'טוען…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-ink-muted">
      <Spinner className="size-8 text-brand-700" />
      <span>{label}</span>
    </div>
  )
}
