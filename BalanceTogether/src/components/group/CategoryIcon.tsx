import { Backpack, BedDouble, Car, PartyPopper, Shapes, ShoppingCart, Tag, Utensils, type LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

const ICONS: Record<string, LucideIcon> = {
  אוכל: Utensils,
  קניות: ShoppingCart,
  תחבורה: Car,
  לינה: BedDouble,
  בילויים: PartyPopper,
  ציוד: Backpack,
  שונות: Shapes,
}

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Tag
  return <Icon className={cn('size-4', className)} aria-hidden="true" />
}
