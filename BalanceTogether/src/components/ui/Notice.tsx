import type { ReactNode } from 'react'
import { Info, ShieldAlert } from 'lucide-react'
import { cn } from '@/utils/cn'

const styles = {
  info: 'border-brand-200 bg-brand-50 text-brand-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
}

export function Notice({ kind = 'info', children, className }: { kind?: keyof typeof styles; children: ReactNode; className?: string }) {
  const Icon = kind === 'warning' ? ShieldAlert : Info
  return (
    <div className={cn('flex items-start gap-2.5 rounded-xl border p-3 text-sm leading-relaxed', styles[kind], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}
