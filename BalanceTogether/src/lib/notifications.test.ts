import { describe, expect, it } from 'vitest'
import type { AppNotification, GroupState } from '@/types/domain'
import { describeNotification, relativeTime } from './notifications'

const state = {
  participants: [
    { id: 'a', display_name: 'דנה', joined_at: '', removed_at: null, is_active: true },
    { id: 'b', display_name: 'יוסי', joined_at: '', removed_at: null, is_active: true },
  ],
} as unknown as GroupState

const make = (type: AppNotification['type'], payload: Record<string, unknown>): AppNotification => ({
  id: '1',
  type,
  payload,
  created_at: '2026-12-13T10:00:00Z',
  read_at: null,
})

describe('describeNotification', () => {
  it('describes an added expense with the balance change', () => {
    const v = describeNotification(
      make('expense_added', { actor_id: 'b', description: 'סופר', amount_agorot: 32000, balance_before: 0, balance_after: -8000 }),
      state,
    )
    expect(v.text).toBe('יוסי הוסיף/ה הוצאה: סופר (₪320.00)')
    expect(v.balance).toEqual({ before: 0, after: -8000 })
  })

  it('omits the balance line when nothing changed', () => {
    const v = describeNotification(
      make('expense_updated', { actor_id: 'b', description: 'סופר', amount_agorot: 100, balance_before: 50, balance_after: 50 }),
      state,
    )
    expect(v.balance).toBeUndefined()
  })

  it('distinguishes joining from being added', () => {
    expect(describeNotification(make('participant_joined', { actor_id: 'b', participant_id: 'b', display_name: 'יוסי' }), state).text)
      .toBe('יוסי הצטרף/ה לקבוצה')
    expect(describeNotification(make('participant_joined', { actor_id: 'a', participant_id: 'b', display_name: 'יוסי' }), state).text)
      .toBe('דנה הוסיף/ה את יוסי לקבוצה')
  })

  it('describes transfers', () => {
    expect(describeNotification(make('transfer_reported', { from_id: 'b', to_id: 'a', amount_agorot: 15000 }), state).text)
      .toBe('יוסי דיווח/ה על העברה של ₪150.00 אלייך – ממתין לאישורך')
    expect(describeNotification(make('transfer_confirmed', { from_id: 'b', to_id: 'a', amount_agorot: 15000 }), state).tone)
      .toBe('success')
  })

  it('survives a malformed payload', () => {
    expect(() => describeNotification(make('expense_added', {}), state)).not.toThrow()
  })
})

describe('relativeTime', () => {
  const now = new Date('2026-12-13T12:00:00Z')
  it('formats recent times', () => {
    expect(relativeTime('2026-12-13T11:59:30Z', now)).toBe('עכשיו')
    expect(relativeTime('2026-12-13T11:55:00Z', now)).toContain('5')
  })
})
