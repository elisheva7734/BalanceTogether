import { Scale } from 'lucide-react'
import { cn } from '@/utils/cn'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
        <Scale className="size-5" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold tracking-tight text-ink">ביחד באיזון</span>
    </span>
  )
}
