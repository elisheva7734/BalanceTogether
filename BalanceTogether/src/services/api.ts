import type { CreateGroupResult, GroupState, JoinResult, NotificationsResult, RemovalPreview } from '@/types/domain'
import { getSupabase } from './supabase'

/** Error returned by a database function; `code` is the short code raised in SQL. */
export class ApiError extends Error {
  readonly code: string

  constructor(code: string) {
    super(code)
    this.name = 'ApiError'
    this.code = code
  }
}

export interface ExpenseInput {
  description: string
  amountAgorot: number
  payerId: string
  categoryId: string
  /** YYYY-MM-DD */
  expenseDate: string
  notes: string | null
}

function expenseArgs(input: ExpenseInput) {
  return {
    p_description: input.description,
    p_amount_agorot: input.amountAgorot,
    p_payer_id: input.payerId,
    p_category_id: input.categoryId,
    p_expense_date: input.expenseDate,
    p_notes: input.notes,
  }
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (error) {
    const isNetwork = !error.code && /fetch|network/i.test(error.message ?? '')
    throw new ApiError(isNetwork ? 'network' : error.message || 'unknown')
  }
  return data as T
}

/**
 * All server operations. Every call is checked and executed inside the database;
 * the browser never touches tables directly.
 */
export const api = {
  createGroup: (groupName: string, creatorName: string) =>
    call<CreateGroupResult>('create_group', { p_group_name: groupName, p_creator_name: creatorName }),

  getGroupState: (token: string) => call<GroupState>('get_group_state', { p_token: token }),

  addParticipant: (token: string, displayName: string, actorId?: string) =>
    call<JoinResult>('add_participant', {
      p_token: token,
      p_display_name: displayName,
      p_actor: actorId ?? null,
    }),

  previewRemoveParticipant: (token: string, participantId: string) =>
    call<RemovalPreview>('preview_remove_participant', { p_token: token, p_participant: participantId }),

  addCategory: (token: string, name: string, actorId: string) =>
    call<{ category_id: string }>('add_category', { p_token: token, p_name: name, p_actor: actorId }),

  /** `requestId` must stay the same when the same form is re-sent, so it is saved only once. */
  addExpense: (token: string, actorId: string, requestId: string, input: ExpenseInput) =>
    call<{ expense_id: string; duplicate: boolean }>('add_expense', {
      p_token: token,
      p_request_id: requestId,
      p_actor: actorId,
      ...expenseArgs(input),
    }),

  /** `expectedUpdatedAt` is the version the user edited; a newer version on the server is refused. */
  updateExpense: (token: string, actorId: string, expenseId: string, expectedUpdatedAt: string, input: ExpenseInput) =>
    call<{ expense_id: string; updated_at: string }>('update_expense', {
      p_token: token,
      p_actor: actorId,
      p_expense_id: expenseId,
      p_expected_updated_at: expectedUpdatedAt,
      ...expenseArgs(input),
    }),

  deleteExpense: (token: string, actorId: string, expenseId: string) =>
    call<{ expense_id: string; already_deleted: boolean }>('delete_expense', {
      p_token: token,
      p_actor: actorId,
      p_expense_id: expenseId,
    }),

  /** The actor is the sender. Saved as pending; balances change only after the recipient confirms. */
  reportTransfer: (token: string, actorId: string, requestId: string, toId: string, amountAgorot: number, note: string | null) =>
    call<{ transfer_id: string; duplicate: boolean }>('report_transfer', {
      p_token: token,
      p_request_id: requestId,
      p_actor: actorId,
      p_to_id: toId,
      p_amount_agorot: amountAgorot,
      p_note: note,
    }),

  confirmTransfer: (token: string, actorId: string, transferId: string) =>
    call<{ transfer_id: string; status: string }>('confirm_transfer', { p_token: token, p_actor: actorId, p_transfer_id: transferId }),

  rejectTransfer: (token: string, actorId: string, transferId: string) =>
    call<{ transfer_id: string; status: string }>('reject_transfer', { p_token: token, p_actor: actorId, p_transfer_id: transferId }),

  cancelTransfer: (token: string, actorId: string, transferId: string) =>
    call<{ transfer_id: string; status: string }>('cancel_transfer', { p_token: token, p_actor: actorId, p_transfer_id: transferId }),

  getNotifications: (token: string, participantId: string, limit = 50) =>
    call<NotificationsResult>('get_notifications', { p_token: token, p_participant: participantId, p_limit: limit }),

  /** Marks the given notifications as read, or all of them when `ids` is omitted. Returns how many. */
  markNotificationsRead: (token: string, participantId: string, ids?: string[]) =>
    call<number>('mark_notifications_read', { p_token: token, p_participant: participantId, p_ids: ids ?? null }),

  removeParticipant: (token: string, participantId: string, actorId: string) =>
    call<{ participant_id: string; balance_agorot: number }>('remove_participant', {
      p_token: token,
      p_participant: participantId,
      p_actor: actorId,
    }),
}
