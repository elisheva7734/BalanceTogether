import { describe, expect, it } from 'vitest'
import { formatAgorot, parseShekels, splitEqually } from './money'

describe('splitEqually', () => {
  it('always adds up exactly to the amount', () => {
    expect(splitEqually(40000, 4)).toEqual([10000, 10000, 10000, 10000])
    expect(splitEqually(10000, 3)).toEqual([3334, 3333, 3333])
    expect(splitEqually(1, 3)).toEqual([1, 0, 0])
    for (let amount = 1; amount < 500; amount += 7) {
      for (let n = 1; n <= 9; n++) {
        const parts = splitEqually(amount, n)
        expect(parts).toHaveLength(n)
        expect(parts.reduce((a, b) => a + b, 0)).toBe(amount)
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('returns nothing for empty input', () => {
    expect(splitEqually(100, 0)).toEqual([])
    expect(splitEqually(0, 3)).toEqual([])
  })
})

describe('formatAgorot', () => {
  it('formats whole agorot as shekels', () => {
    expect(formatAgorot(123456)).toBe('₪1,234.56')
    expect(formatAgorot(5)).toBe('₪0.05')
    expect(formatAgorot(0)).toBe('₪0.00')
    expect(formatAgorot(-500)).toBe('-₪5.00')
  })
})

describe('parseShekels', () => {
  it('parses valid amounts exactly, without floating point errors', () => {
    expect(parseShekels('12')).toBe(1200)
    expect(parseShekels('12.5')).toBe(1250)
    expect(parseShekels('0.1')).toBe(10)
    expect(parseShekels('0.29')).toBe(29)
    expect(parseShekels('1,234.56')).toBe(123456)
    expect(parseShekels(' ₪ 40 ')).toBe(4000)
  })

  it('rejects invalid input', () => {
    for (const bad of ['', 'abc', '0', '0.00', '-5', '1.234', '1.2.3', '12a']) {
      expect(parseShekels(bad)).toBeNull()
    }
  })
})
