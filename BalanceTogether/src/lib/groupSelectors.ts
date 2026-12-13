import type { Agorot, GroupState } from '@/types/domain'

export function participantName(state: GroupState, id: string): string {
  return state.participants.find((p) => p.id === id)?.display_name ?? 'משתתף לא ידוע'
}

export function balanceOf(state: GroupState, id: string): Agorot {
  return state.balances.find((b) => b.participant_id === id)?.balance_agorot ?? 0
}

export function totalExpenses(state: GroupState): Agorot {
  return state.expenses.reduce((sum, e) => sum + e.amount_agorot, 0)
}

const dateFormat = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDate(iso: string): string {
  // Plain dates ("2026-12-01") are read as local dates, not UTC midnight.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso)
  return dateFormat.format(date)
}
