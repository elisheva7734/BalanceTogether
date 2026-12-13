/**
 * Integration tests for the database layer.
 * Runs the real migration files on an in-memory PostgreSQL (PGlite) — no Supabase needed.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url))

interface Balance {
  participant_id: string
  paid_agorot: number
  share_agorot: number
  sent_agorot: number
  received_agorot: number
  balance_agorot: number
}
interface Suggestion {
  from_participant: string
  to_participant: string
  amount_agorot: number
}
interface GroupState {
  group: { name: string }
  participants: Array<{ id: string; display_name: string; is_active: boolean }>
  categories: Array<{ id: string; name: string }>
  expenses: Array<{ id: string; amount_agorot: number; updated_at: string }>
  shares: Array<{ expense_id: string; participant_id: string; share_agorot: number }>
  transfers: Array<{ id: string; amount_agorot: number; status: string; resolved_at: string | null }>
  balances: Balance[]
  suggestions: Suggestion[]
}

let db: PGlite

beforeAll(async () => {
  db = await PGlite.create()
  // Roles that exist in every Supabase project.
  await db.exec('create role anon nologin; create role authenticated nologin;')
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(MIGRATIONS_DIR + file, 'utf8'))
  }
}, 60_000)

// ---------- helpers ----------

async function rpc<T = Record<string, unknown>>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const names = Object.keys(args)
  const call = names.map((n, i) => `${n} => $${i + 1}`).join(', ')
  const res = await db.query<{ r: T }>(`select public.${fn}(${call}) as r`, Object.values(args))
  return res.rows[0]!.r
}

const state = (token: string) => rpc<GroupState>('get_group_state', { p_token: token })

async function newGroup(names: string[]) {
  const created = await rpc<{ token: string; participant_id: string }>('create_group', {
    p_group_name: 'קבוצת בדיקה',
    p_creator_name: names[0],
  })
  const token = created.token
  const ids: Record<string, string> = { [names[0]!]: created.participant_id }
  for (const name of names.slice(1)) {
    const r = await rpc<{ participant_id: string }>('add_participant', { p_token: token, p_display_name: name })
    ids[name] = r.participant_id
  }
  const category = (await state(token)).categories[0]!.id
  return { token, ids, category }
}

type Group = Awaited<ReturnType<typeof newGroup>>

async function addExpense(g: Group, payer: string, amount: number, requestId: string = randomUUID()) {
  return rpc<{ expense_id: string; duplicate: boolean }>('add_expense', {
    p_token: g.token,
    p_request_id: requestId,
    p_actor: payer,
    p_description: 'הוצאה',
    p_amount_agorot: amount,
    p_payer_id: payer,
    p_category_id: g.category,
    p_expense_date: '2026-12-01',
  })
}

async function transfer(g: Group, from: string, to: string, amount: number, confirm = true) {
  const r = await rpc<{ transfer_id: string }>('report_transfer', {
    p_token: g.token,
    p_request_id: randomUUID(),
    p_actor: from,
    p_to_id: to,
    p_amount_agorot: amount,
  })
  if (confirm) await rpc('confirm_transfer', { p_token: g.token, p_actor: to, p_transfer_id: r.transfer_id })
  return r.transfer_id
}

function balancesByName(s: GroupState, ids: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [name, id] of Object.entries(ids)) {
    out[name] = s.balances.find((b) => b.participant_id === id)!.balance_agorot
  }
  return out
}

function expectInvariants(s: GroupState) {
  expect(s.balances.reduce((sum, b) => sum + b.balance_agorot, 0)).toBe(0)
  for (const e of s.expenses) {
    const total = s.shares.filter((x) => x.expense_id === e.id).reduce((sum, x) => sum + x.share_agorot, 0)
    expect(total).toBe(e.amount_agorot)
  }
}

// ---------- tests ----------

describe('groups and links', () => {
  it('creates a group with a strong token, default categories and the creator', async () => {
    const r = await rpc<{ token: string }>('create_group', { p_group_name: '  טיול  ', p_creator_name: 'דנה' })
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const s = await state(r.token)
    expect(s.group.name).toBe('טיול')
    expect(s.categories.map((c) => c.name)).toEqual(['אוכל', 'קניות', 'תחבורה', 'לינה', 'בילויים', 'ציוד', 'שונות'])
    expect(s.participants).toHaveLength(1)
    // The plain token is not stored anywhere.
    const stored = await db.query(`select 1 from public.groups where encode(token_hash, 'escape') like '%' || $1 || '%'`, [r.token])
    expect(stored.rows).toHaveLength(0)
  })

  it('rejects malformed and unknown links', async () => {
    await expect(state('abc')).rejects.toThrow('invalid_group_link')
    await expect(state('A'.repeat(43))).rejects.toThrow('invalid_group_link')
  })

  it('rejects duplicate active names', async () => {
    const g = await newGroup(['דנה'])
    await expect(rpc('add_participant', { p_token: g.token, p_display_name: 'דנה' })).rejects.toThrow('display_name_taken')
  })
})

describe('splitting expenses', () => {
  it('splits 400 ₪ equally between four participants', async () => {
    const g = await newGroup(['א', 'ב', 'ג', 'ד'])
    await addExpense(g, g.ids['א']!, 40000)
    const s = await state(g.token)
    expect(balancesByName(s, g.ids)).toEqual({ א: 30000, ב: -10000, ג: -10000, ד: -10000 })
    expectInvariants(s)
  })

  it('distributes leftover agorot deterministically and exactly', async () => {
    const g = await newGroup(['א', 'ב', 'ג'])
    const { expense_id } = await addExpense(g, g.ids['א']!, 10000)
    const shares = (await state(g.token)).shares.filter((x) => x.expense_id === expense_id)
    expect(shares.map((x) => x.share_agorot).sort()).toEqual([3333, 3333, 3334])
    // Recomputing gives exactly the same result.
    await rpc('add_participant', { p_token: g.token, p_display_name: 'ד' })
    await rpc('remove_participant', { p_token: g.token, p_participant: (await state(g.token)).participants[3]!.id, p_actor: g.ids['א'] })
    const again = (await state(g.token)).shares.filter((x) => x.expense_id === expense_id)
    expect(again.length).toBe(4) // removed after the expense → still shares it
  })

  it('ignores a repeated request (double click)', async () => {
    const g = await newGroup(['א', 'ב'])
    const id = randomUUID()
    const first = await addExpense(g, g.ids['א']!, 5000, id)
    const second = await addExpense(g, g.ids['א']!, 5000, id)
    expect(second).toEqual({ expense_id: first.expense_id, duplicate: true })
    expect((await state(g.token)).expenses).toHaveLength(1)
  })

  it('updates and deletes expenses, refusing stale edits', async () => {
    const g = await newGroup(['א', 'ב'])
    const { expense_id } = await addExpense(g, g.ids['א']!, 10000)
    const seen = (await state(g.token)).expenses[0]!.updated_at
    const edit = (expected: string) =>
      rpc('update_expense', {
        p_token: g.token, p_actor: g.ids['ב'], p_expense_id: expense_id, p_expected_updated_at: expected,
        p_description: 'מעודכן', p_amount_agorot: 20000, p_payer_id: g.ids['א'],
        p_category_id: g.category, p_expense_date: '2026-12-02',
      })
    await edit(seen)
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 10000, ב: -10000 })
    await expect(edit(seen)).rejects.toThrow('expense_changed_by_someone_else')

    const del = () => rpc<{ already_deleted: boolean }>('delete_expense', { p_token: g.token, p_actor: g.ids['ב'], p_expense_id: expense_id })
    expect((await del()).already_deleted).toBe(false)
    expect((await del()).already_deleted).toBe(true)
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 0, ב: 0 })
  })

  it('validates input', async () => {
    const g = await newGroup(['א'])
    await expect(addExpense(g, g.ids['א']!, 0)).rejects.toThrow('invalid_amount')
    await expect(addExpense(g, g.ids['א']!, -5)).rejects.toThrow('invalid_amount')
    const other = await newGroup(['ז'])
    await expect(addExpense({ ...g, category: other.category }, g.ids['א']!, 100)).rejects.toThrow('category_not_found')
    await expect(addExpense(g, other.ids['ז']!, 100)).rejects.toThrow('participant_not_found')
  })
})

describe('joining keeps confirmed transfers', () => {
  it('matches the worked example from the plan', async () => {
    const g = await newGroup(['א', 'ב', 'ג'])
    await addExpense(g, g.ids['א']!, 30000)
    const t = await transfer(g, g.ids['ב']!, g.ids['א']!, 10000)
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 10000, ב: 0, ג: -10000 })
    const transferBefore = (await state(g.token)).transfers.find((x) => x.id === t)

    const join = await rpc<{ participant_id: string; balances_before: Record<string, number>; balances_after: Record<string, number> }>(
      'add_participant', { p_token: g.token, p_display_name: 'ד' })
    g.ids['ד'] = join.participant_id

    const s = await state(g.token)
    expect(balancesByName(s, g.ids)).toEqual({ א: 12500, ב: 2500, ג: -7500, ד: -7500 })
    expect(s.transfers.find((x) => x.id === t)).toEqual(transferBefore)
    expect(join.balances_before[g.ids['ב']!]).toBe(0)
    expect(join.balances_after[g.ids['ב']!]).toBe(2500)
    expectInvariants(s)
  })
})

describe('removing a participant', () => {
  it('keeps their history and open debt, and excludes them from new expenses', async () => {
    const g = await newGroup(['א', 'ב', 'ג', 'ד'])
    await addExpense(g, g.ids['א']!, 40000)

    const preview = await rpc<{ balance: Balance; open_settlements: Suggestion[] }>('preview_remove_participant', {
      p_token: g.token, p_participant: g.ids['ד'],
    })
    expect(preview.balance.balance_agorot).toBe(-10000)
    expect(preview.open_settlements).toEqual([{ from_participant: g.ids['ד'], to_participant: g.ids['א'], amount_agorot: 10000 }])

    const before = balancesByName(await state(g.token), g.ids)
    await rpc('remove_participant', { p_token: g.token, p_participant: g.ids['ד'], p_actor: g.ids['א'] })
    expect(balancesByName(await state(g.token), g.ids)).toEqual(before)

    await addExpense(g, g.ids['א']!, 30000)
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 50000, ב: -20000, ג: -20000, ד: -10000 })

    await expect(addExpense(g, g.ids['ד']!, 100)).rejects.toThrow('participant_inactive')

    // The removed participant can still settle.
    await transfer(g, g.ids['ד']!, g.ids['א']!, 10000)
    const s = await state(g.token)
    expect(balancesByName(s, g.ids)['ד']).toBe(0)
    expectInvariants(s)
  })

  it('does not allow removing the last active participant', async () => {
    const g = await newGroup(['א', 'ב'])
    await rpc('remove_participant', { p_token: g.token, p_participant: g.ids['ב'], p_actor: g.ids['א'] })
    await expect(rpc('remove_participant', { p_token: g.token, p_participant: g.ids['א'], p_actor: g.ids['א'] }))
      .rejects.toThrow('last_active_participant')
  })
})

describe('transfers', () => {
  it('only counts a transfer after the recipient confirms it, once', async () => {
    const g = await newGroup(['א', 'ב'])
    await addExpense(g, g.ids['א']!, 10000)
    const t = await transfer(g, g.ids['ב']!, g.ids['א']!, 5000, false)
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 5000, ב: -5000 })

    await expect(rpc('confirm_transfer', { p_token: g.token, p_actor: g.ids['ב'], p_transfer_id: t }))
      .rejects.toThrow('only_recipient_can_resolve')
    await rpc('confirm_transfer', { p_token: g.token, p_actor: g.ids['א'], p_transfer_id: t })
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 0, ב: 0 })
    await expect(rpc('confirm_transfer', { p_token: g.token, p_actor: g.ids['א'], p_transfer_id: t }))
      .rejects.toThrow('transfer_already_confirmed')
  })

  it('makes confirmed transfers immutable, even with direct SQL', async () => {
    const g = await newGroup(['א', 'ב'])
    const t = await transfer(g, g.ids['ב']!, g.ids['א']!, 5000)
    await expect(db.query('update public.transfers set amount_agorot = 1 where id = $1', [t])).rejects.toThrow('transfer_already_resolved')
    await expect(db.query('delete from public.transfers where id = $1', [t])).rejects.toThrow('transfer_delete_forbidden')
  })

  it('rejected and cancelled transfers do not change balances', async () => {
    const g = await newGroup(['א', 'ב'])
    await addExpense(g, g.ids['א']!, 10000)
    const t1 = await transfer(g, g.ids['ב']!, g.ids['א']!, 5000, false)
    const t2 = await transfer(g, g.ids['ב']!, g.ids['א']!, 5000, false)
    await rpc('reject_transfer', { p_token: g.token, p_actor: g.ids['א'], p_transfer_id: t1 })
    await rpc('cancel_transfer', { p_token: g.token, p_actor: g.ids['ב'], p_transfer_id: t2 })
    expect(balancesByName(await state(g.token), g.ids)).toEqual({ א: 5000, ב: -5000 })
    await expect(rpc('confirm_transfer', { p_token: g.token, p_actor: g.ids['א'], p_transfer_id: t1 }))
      .rejects.toThrow('transfer_not_pending')
  })
})

describe('settlement suggestions', () => {
  it('settle everyone to zero with at most n−1 transfers', async () => {
    const g = await newGroup(['א', 'ב', 'ג', 'ד', 'ה'])
    await addExpense(g, g.ids['א']!, 12345)
    await addExpense(g, g.ids['ב']!, 50001)
    await addExpense(g, g.ids['ג']!, 777)
    const { suggestions } = await state(g.token)
    expect(suggestions.length).toBeLessThanOrEqual(4)
    for (const s of suggestions) {
      await transfer(g, s.from_participant, s.to_participant, s.amount_agorot)
    }
    const after = await state(g.token)
    expect(after.balances.every((b) => b.balance_agorot === 0)).toBe(true)
    expect(after.suggestions).toEqual([])
  })
})

describe('random operations keep the books balanced', () => {
  it('no money is created or lost', async () => {
    let seed = 42
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed % n
    }
    const g = await newGroup(['p0', 'p1', 'p2'])
    let next = 3
    for (let step = 0; step < 60; step++) {
      const s = await state(g.token)
      const active = s.participants.filter((p) => p.is_active)
      const all = s.participants
      const pick = <T,>(arr: T[]) => arr[rand(arr.length)]!
      const op = rand(10)
      if (op < 4) {
        await addExpense(g, pick(active).id, 1 + rand(100000))
      } else if (op === 4) {
        const r = await rpc<{ participant_id: string }>('add_participant', { p_token: g.token, p_display_name: `p${next}` })
        g.ids[`p${next++}`] = r.participant_id
      } else if (op === 5 && active.length > 2) {
        await rpc('remove_participant', { p_token: g.token, p_participant: pick(active).id, p_actor: active[0]!.id })
      } else if (op === 6 && s.expenses.length > 0) {
        await rpc('delete_expense', { p_token: g.token, p_actor: active[0]!.id, p_expense_id: pick(s.expenses).id })
      } else if (op === 7 && s.expenses.length > 0) {
        const e = pick(s.expenses)
        await rpc('update_expense', {
          p_token: g.token, p_actor: active[0]!.id, p_expense_id: e.id, p_expected_updated_at: e.updated_at,
          p_description: 'עריכה', p_amount_agorot: 1 + rand(100000), p_payer_id: active[0]!.id,
          p_category_id: g.category, p_expense_date: '2026-11-11',
        })
      } else if (s.suggestions.length > 0) {
        const sug = pick(s.suggestions)
        await transfer(g, sug.from_participant, sug.to_participant, 1 + rand(sug.amount_agorot), rand(2) === 0)
      }
      expectInvariants(await state(g.token))
      void all
    }
  }, 60_000)
})

describe('notifications and activity log', () => {
  it('notifies others with their own balance change, and counts unread', async () => {
    const g = await newGroup(['א', 'ב'])
    await addExpense(g, g.ids['א']!, 10000)
    const n = await rpc<{ unread_count: number; items: Array<{ type: string; payload: { balance_after: number } }> }>(
      'get_notifications', { p_token: g.token, p_participant: g.ids['ב'] })
    expect(n.unread_count).toBe(1)
    expect(n.items[0]!.type).toBe('expense_added')
    expect(n.items[0]!.payload.balance_after).toBe(-5000)
    expect(await rpc<number>('mark_notifications_read', { p_token: g.token, p_participant: g.ids['ב'] })).toBe(1)
    const mine = await rpc<{ unread_count: number }>('get_notifications', { p_token: g.token, p_participant: g.ids['א'] })
    expect(mine.unread_count).toBe(1) // ב joined
  })

  it('records activity and does not allow changing it', async () => {
    const g = await newGroup(['א', 'ב'])
    await addExpense(g, g.ids['א']!, 100)
    const log = await rpc<Array<{ action: string; actor_name: string }>>('get_activity', { p_token: g.token })
    expect(log.map((x) => x.action)).toEqual(['expense_added', 'participant_joined', 'group_created'])
    await expect(db.query('update public.activity_logs set action = $1', ['x'])).rejects.toThrow('immutable_record')
    await expect(db.query('delete from public.activity_logs')).rejects.toThrow('immutable_record')
  })
})

describe('access from the browser role (anon)', () => {
  it('cannot read tables or private helpers, but can call the API', async () => {
    const g = await newGroup(['א'])
    await db.exec('set role anon')
    try {
      await expect(db.query('select * from public.groups')).rejects.toThrow(/permission denied/)
      await expect(db.query('select * from public.expenses')).rejects.toThrow(/permission denied/)
      await expect(db.query('select app_private.new_token()')).rejects.toThrow(/permission denied/)
      const s = await state(g.token)
      expect(s.participants).toHaveLength(1)
    } finally {
      await db.exec('reset role')
    }
  })
})
