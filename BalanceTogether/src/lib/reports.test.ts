import { describe, expect, it } from 'vitest'
import type { GroupState } from '@/types/domain'
import { buildGroupReport, buildPersonalReport, inPeriod, type Period } from './reports'

const P = (id: string, name: string, active = true) => ({
  id, display_name: name, joined_at: '2026-01-01T00:00:00Z', removed_at: active ? null : '2026-06-01T00:00:00Z', is_active: active,
})
const E = (id: string, amount: number, payer: string, cat: string, date: string) => ({
  id, description: id, amount_agorot: amount, payer_id: payer, category_id: cat, expense_date: date,
  notes: null, created_at: `${date}T10:00:00Z`, updated_at: `${date}T10:00:00Z`,
})

// a paid 300 (Nov, food) split a/b/c; b paid 100 (Dec, transport) split a/b/c (34/33/33).
const state: GroupState = {
  group: { name: 'טיול', created_at: '2026-01-01T00:00:00Z' },
  participants: [P('a', 'דנה'), P('b', 'יוסי'), P('c', 'נועה', false)],
  categories: [
    { id: 'food', name: 'אוכל', is_default: true },
    { id: 'car', name: 'תחבורה', is_default: true },
  ],
  expenses: [E('e2', 10000, 'b', 'car', '2026-12-05'), E('e1', 30000, 'a', 'food', '2026-11-20')],
  shares: [
    { expense_id: 'e1', participant_id: 'a', share_agorot: 10000 },
    { expense_id: 'e1', participant_id: 'b', share_agorot: 10000 },
    { expense_id: 'e1', participant_id: 'c', share_agorot: 10000 },
    { expense_id: 'e2', participant_id: 'a', share_agorot: 3334 },
    { expense_id: 'e2', participant_id: 'b', share_agorot: 3333 },
    { expense_id: 'e2', participant_id: 'c', share_agorot: 3333 },
  ],
  transfers: [
    { id: 't1', from_id: 'c', to_id: 'a', amount_agorot: 5000, status: 'confirmed', note: null, reported_at: '2026-12-01T09:00:00', resolved_at: '2026-12-02T09:00:00' },
    { id: 't2', from_id: 'b', to_id: 'a', amount_agorot: 1000, status: 'pending', note: null, reported_at: '2026-12-06T09:00:00', resolved_at: null },
  ],
  balances: [],
  suggestions: [{ from_participant: 'c', to_participant: 'a', amount_agorot: 8333 }],
}

describe('inPeriod', () => {
  it('handles every period kind', () => {
    expect(inPeriod('2026-12-05', { kind: 'all' })).toBe(true)
    expect(inPeriod('2026-12-05', { kind: 'month', month: '2026-12' })).toBe(true)
    expect(inPeriod('2026-11-30', { kind: 'month', month: '2026-12' })).toBe(false)
    expect(inPeriod('2026-12-05', { kind: 'year', year: '2026' })).toBe(true)
    expect(inPeriod('2026-12-05', { kind: 'range', from: '2026-12-05', to: '2026-12-05' })).toBe(true)
    expect(inPeriod('2026-12-06', { kind: 'range', from: '', to: '2026-12-05' })).toBe(false)
  })
})

describe('buildGroupReport', () => {
  it('totals everything for all periods, and shares add up to the total', () => {
    const r = buildGroupReport(state, { kind: 'all' })
    expect(r.totalAgorot).toBe(40000)
    expect(r.count).toBe(2)
    expect(r.byCategory.map((c) => [c.name, c.totalAgorot])).toEqual([['אוכל', 30000], ['תחבורה', 10000]])
    expect(r.byParticipant.reduce((s, p) => s + p.shareAgorot, 0)).toBe(r.totalAgorot)
    expect(r.byParticipant.reduce((s, p) => s + p.paidAgorot, 0)).toBe(r.totalAgorot)
    expect(r.confirmed.map((t) => t.id)).toEqual(['t1'])
    expect(r.pending.map((t) => t.id)).toEqual(['t2'])
  })

  it('filters by month', () => {
    const dec: Period = { kind: 'month', month: '2026-12' }
    const r = buildGroupReport(state, dec)
    expect(r.totalAgorot).toBe(10000)
    expect(r.byParticipant.find((p) => p.participantId === 'a')).toMatchObject({ paidAgorot: 0, shareAgorot: 3334 })
    expect(buildGroupReport(state, { kind: 'month', month: '2026-11' }).confirmed).toEqual([])
  })
})

describe('buildPersonalReport', () => {
  it('lists my expenses, shares, debts and transfers', () => {
    const r = buildPersonalReport(state, 'c', { kind: 'all' })
    expect(r.paidAgorot).toBe(0)
    expect(r.shareAgorot).toBe(13333)
    expect(r.expenses).toHaveLength(2)
    expect(r.toPay).toHaveLength(1)
    expect(r.toReceive).toHaveLength(0)
    expect(r.confirmed.map((t) => t.id)).toEqual(['t1'])
  })
})
