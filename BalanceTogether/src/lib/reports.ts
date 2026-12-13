import type { Agorot, Expense, GroupState, SettlementSuggestion, Transfer } from '@/types/domain'

export type Period =
  | { kind: 'all' }
  | { kind: 'month'; month: string } // YYYY-MM
  | { kind: 'year'; year: string } // YYYY
  | { kind: 'range'; from: string; to: string } // YYYY-MM-DD, inclusive; either may be ''

/** Local calendar date (YYYY-MM-DD) of a timestamp, in the user's time zone. */
export function localDate(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Whether a YYYY-MM-DD date falls in the period. */
export function inPeriod(date: string, period: Period): boolean {
  switch (period.kind) {
    case 'all':
      return true
    case 'month':
      return date.startsWith(`${period.month}-`)
    case 'year':
      return date.startsWith(`${period.year}-`)
    case 'range':
      return (!period.from || date >= period.from) && (!period.to || date <= period.to)
  }
}

const monthFmt = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric' })
const dayFmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })
const day = (d: string) => dayFmt.format(new Date(`${d}T00:00:00`))

export function periodLabel(period: Period): string {
  switch (period.kind) {
    case 'all':
      return 'כל התקופות'
    case 'month':
      return monthFmt.format(new Date(`${period.month}-01T00:00:00`))
    case 'year':
      return `שנת ${period.year}`
    case 'range':
      if (period.from && period.to) return `${day(period.from)} – ${day(period.to)}`
      if (period.from) return `מ־${day(period.from)}`
      if (period.to) return `עד ${day(period.to)}`
      return 'כל התקופות'
  }
}

export interface CategoryRow {
  categoryId: string
  name: string
  totalAgorot: Agorot
  count: number
}

export interface ParticipantRow {
  participantId: string
  name: string
  isActive: boolean
  paidAgorot: Agorot
  shareAgorot: Agorot
}

export interface GroupReport {
  totalAgorot: Agorot
  count: number
  byCategory: CategoryRow[]
  byParticipant: ParticipantRow[]
  confirmed: Transfer[]
  pending: Transfer[]
  expenses: Expense[]
}

function shareMap(state: GroupState): Map<string, Map<string, Agorot>> {
  const map = new Map<string, Map<string, Agorot>>()
  for (const s of state.shares) {
    if (!map.has(s.expense_id)) map.set(s.expense_id, new Map())
    map.get(s.expense_id)!.set(s.participant_id, s.share_agorot)
  }
  return map
}

/**
 * Aggregates the expenses and transfers of a period. Expenses count by their date;
 * confirmed transfers by the day they were confirmed; pending ones by the day reported.
 * Shares come from the server, so the totals match the official balances exactly.
 */
export function buildGroupReport(state: GroupState, period: Period): GroupReport {
  const expenses = state.expenses.filter((e) => inPeriod(e.expense_date, period))
  const shares = shareMap(state)

  const categories = new Map<string, CategoryRow>()
  for (const e of expenses) {
    const row = categories.get(e.category_id) ?? {
      categoryId: e.category_id,
      name: state.categories.find((c) => c.id === e.category_id)?.name ?? 'ללא קטגוריה',
      totalAgorot: 0,
      count: 0,
    }
    row.totalAgorot += e.amount_agorot
    row.count += 1
    categories.set(e.category_id, row)
  }

  const byParticipant: ParticipantRow[] = state.participants.map((p) => ({
    participantId: p.id,
    name: p.display_name,
    isActive: p.is_active,
    paidAgorot: expenses.filter((e) => e.payer_id === p.id).reduce((s, e) => s + e.amount_agorot, 0),
    shareAgorot: expenses.reduce((s, e) => s + (shares.get(e.id)?.get(p.id) ?? 0), 0),
  }))

  return {
    totalAgorot: expenses.reduce((s, e) => s + e.amount_agorot, 0),
    count: expenses.length,
    byCategory: [...categories.values()].sort((a, b) => b.totalAgorot - a.totalAgorot),
    byParticipant,
    confirmed: state.transfers.filter((t) => t.status === 'confirmed' && t.resolved_at && inPeriod(localDate(t.resolved_at), period)),
    pending: state.transfers.filter((t) => t.status === 'pending' && inPeriod(localDate(t.reported_at), period)),
    expenses,
  }
}

export interface PersonalReport {
  paidAgorot: Agorot
  shareAgorot: Agorot
  /** Expenses in the period that I paid or share in, with my share. */
  expenses: Array<{ expense: Expense; myShareAgorot: Agorot }>
  /** Current, all-time position — not limited to the period. */
  balanceAgorot: Agorot
  toPay: SettlementSuggestion[]
  toReceive: SettlementSuggestion[]
  confirmed: Transfer[]
  pending: Transfer[]
}

export function buildPersonalReport(state: GroupState, participantId: string, period: Period): PersonalReport {
  const group = buildGroupReport(state, period)
  const shares = shareMap(state)
  const mine = group.byParticipant.find((r) => r.participantId === participantId)
  const involves = (t: Transfer) => t.from_id === participantId || t.to_id === participantId

  return {
    paidAgorot: mine?.paidAgorot ?? 0,
    shareAgorot: mine?.shareAgorot ?? 0,
    expenses: group.expenses
      .filter((e) => e.payer_id === participantId || shares.get(e.id)?.has(participantId))
      .map((expense) => ({ expense, myShareAgorot: shares.get(expense.id)?.get(participantId) ?? 0 })),
    balanceAgorot: state.balances.find((b) => b.participant_id === participantId)?.balance_agorot ?? 0,
    toPay: state.suggestions.filter((s) => s.from_participant === participantId),
    toReceive: state.suggestions.filter((s) => s.to_participant === participantId),
    confirmed: group.confirmed.filter(involves),
    pending: group.pending.filter(involves),
  }
}

/** Years that have expenses, newest first, always including the current year. */
export function yearsWithData(state: GroupState): string[] {
  const years = new Set(state.expenses.map((e) => e.expense_date.slice(0, 4)))
  years.add(String(new Date().getFullYear()))
  return [...years].sort().reverse()
}
