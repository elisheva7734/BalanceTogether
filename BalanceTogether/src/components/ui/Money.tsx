import { formatAgorot } from '@/utils/money'
import { cn } from '@/utils/cn'
import type { Agorot } from '@/types/domain'

/** An amount, always rendered left-to-right inside Hebrew text. */
export function Money({ agorot, className }: { agorot: Agorot; className?: string }) {
  return <span className={cn('num', className)}>{formatAgorot(agorot)}</span>
}

/** A balance with its meaning in words and color: gets back / owes / settled. */
export function BalanceLabel({ agorot, className }: { agorot: Agorot; className?: string }) {
  if (agorot === 0) return <span className={cn('text-ink-muted', className)}>מאוזן</span>
  const positive = agorot > 0
  return (
    <span className={cn('font-semibold', positive ? 'text-positive' : 'text-negative', className)}>
      {positive ? 'מגיע ' : 'חייב '}
      <Money agorot={Math.abs(agorot)} />
    </span>
  )
}
