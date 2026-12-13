import type { Agorot } from '@/types/domain'

const numberFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 123456 → "₪1,234.56"; -500 → "-₪5.00". Wrap in an LTR element when inside Hebrew text. */
export function formatAgorot(agorot: Agorot): string {
  const sign = agorot < 0 ? '-' : ''
  return `${sign}₪${numberFormat.format(Math.abs(agorot) / 100)}`
}

/**
 * Splits an amount into n whole-agorot parts that add up exactly to the amount.
 * Mirrors the server: everyone gets amount/n, and the leftover agorot go one each to some
 * participants (the server decides who, deterministically). Largest parts first.
 */
export function splitEqually(amount: Agorot, n: number): Agorot[] {
  if (n <= 0 || amount <= 0) return []
  const base = Math.floor(amount / n)
  const extra = amount % n
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0))
}

/** Maximum amount accepted by the server: ₪100,000,000. */
export const MAX_AGOROT = 10_000_000_000

/**
 * Parses what a user typed as shekels into whole agorot.
 * Accepts "12", "12.5", "12.50", "1,234.56", " ₪ 40 ". Returns null if invalid or not positive.
 */
export function parseShekels(input: string): Agorot | null {
  const cleaned = input.replace(/[₪\s,]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [whole = '0', fraction = ''] = cleaned.split('.')
  const agorot = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(agorot) && agorot > 0 ? agorot : null
}
