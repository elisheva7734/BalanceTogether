/** Shapes returned by the database API (see supabase/migrations). Money is always in agorot. */

export type Agorot = number

export interface Participant {
  id: string
  display_name: string
  joined_at: string
  removed_at: string | null
  is_active: boolean
}

export interface Category {
  id: string
  name: string
  is_default: boolean
}

export interface Expense {
  id: string
  description: string
  amount_agorot: Agorot
  payer_id: string
  category_id: string
  expense_date: string
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ExpenseShare {
  expense_id: string
  participant_id: string
  share_agorot: Agorot
}

export type TransferStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled'

export interface Transfer {
  id: string
  from_id: string
  to_id: string
  amount_agorot: Agorot
  status: TransferStatus
  note: string | null
  reported_at: string
  resolved_at: string | null
}

export interface Balance {
  participant_id: string
  paid_agorot: Agorot
  share_agorot: Agorot
  sent_agorot: Agorot
  received_agorot: Agorot
  /** Positive: should receive money. Negative: owes money. */
  balance_agorot: Agorot
}

export interface SettlementSuggestion {
  from_participant: string
  to_participant: string
  amount_agorot: Agorot
}

export interface GroupState {
  group: { name: string; created_at: string }
  participants: Participant[]
  categories: Category[]
  expenses: Expense[]
  shares: ExpenseShare[]
  transfers: Transfer[]
  balances: Balance[]
  suggestions: SettlementSuggestion[]
}

/** participant id → balance in agorot */
export type BalanceSnapshot = Record<string, Agorot>

export type NotificationType =
  | 'expense_added'
  | 'expense_updated'
  | 'expense_deleted'
  | 'participant_joined'
  | 'participant_removed'
  | 'transfer_reported'
  | 'transfer_confirmed'
  | 'transfer_rejected'
  | 'transfer_cancelled'
  | 'debt_reminder'

export interface AppNotification {
  id: string
  type: NotificationType
  /** Free-form details from the server: ids, amounts, description, balance_before/after. */
  payload: Record<string, unknown>
  created_at: string
  read_at: string | null
}

export interface NotificationsResult {
  unread_count: number
  items: AppNotification[]
}

export interface CreateGroupResult {
  token: string
  participant_id: string
}

export interface JoinResult {
  participant_id: string
  balances_before: BalanceSnapshot
  balances_after: BalanceSnapshot
}

export interface RemovalPreview {
  participant_id: string
  display_name: string
  balance: Balance
  open_settlements: SettlementSuggestion[]
  pending_transfers: number
  is_last_active: boolean
}
