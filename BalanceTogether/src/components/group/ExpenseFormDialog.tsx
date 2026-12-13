import { useId, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, ConfirmDialog, Dialog, Money, Notice, TextField, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorCode, errorMessage } from '@/lib/errors'
import { api, type ExpenseInput } from '@/services/api'
import type { Expense } from '@/types/domain'
import { cn } from '@/utils/cn'
import { newRequestId, todayLocal } from '@/utils/ids'
import { formatAgorot, MAX_AGOROT, parseShekels, splitEqually } from '@/utils/money'
import { CategoryIcon } from './CategoryIcon'
import { useGroup } from './GroupContext'

interface Props {
  /** null = new expense */
  expense: Expense | null
  onClose: () => void
}

type Errors = Partial<Record<'amount' | 'description' | 'payer' | 'category' | 'date' | 'notes', string>>

const selectClass =
  'h-11 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20'

/** Add / edit an expense. Mount it with a new `key` each time it opens, so it starts fresh. */
export function ExpenseFormDialog({ expense, onClose }: Props) {
  const { token, state, me, refresh } = useGroup()
  const toast = useToast()
  const ids = { payer: useId(), date: useId(), notes: useId() }
  const isEdit = expense !== null

  const [requestId] = useState(newRequestId) // same id for every retry of this form
  const [amount, setAmount] = useState(expense ? (expense.amount_agorot / 100).toFixed(2) : '')
  const [description, setDescription] = useState(expense?.description ?? '')
  const [payerId, setPayerId] = useState(expense?.payer_id ?? me.id)
  const [categoryId, setCategoryId] = useState(expense?.category_id ?? '')
  const [date, setDate] = useState(expense?.expense_date ?? todayLocal())
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [newCategory, setNewCategory] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const save = useAsyncAction((input: ExpenseInput): Promise<{ expense_id: string }> =>
    expense
      ? api.updateExpense(token, me.id, expense.id, expense.updated_at, input)
      : api.addExpense(token, me.id, requestId, input),
  )
  const remove = useAsyncAction(() => api.deleteExpense(token, me.id, expense!.id))
  const createCategory = useAsyncAction((name: string) => api.addCategory(token, name, me.id))

  // Payer options: active participants, plus the current payer of an edited expense if removed since.
  const payers = state.participants.filter((p) => p.is_active || p.id === expense?.payer_id)

  // Who shares this expense: for an existing one, the server's shares; for a new one, all active participants.
  const shareCount = expense
    ? state.shares.filter((s) => s.expense_id === expense.id).length
    : state.participants.filter((p) => p.is_active).length
  const parsed = parseShekels(amount)
  const parts = parsed ? splitEqually(parsed, shareCount) : []

  function validate(): ExpenseInput | null {
    const e: Errors = {}
    const desc = description.trim()
    if (!parsed) e.amount = 'יש להזין סכום חיובי, עד שתי ספרות אחרי הנקודה'
    else if (parsed > MAX_AGOROT) e.amount = 'הסכום גבוה מדי'
    if (!desc) e.description = 'יש להזין תיאור'
    else if (desc.length > 120) e.description = 'התיאור ארוך מדי (עד 120 תווים)'
    if (!payerId) e.payer = 'יש לבחור מי שילם'
    if (!categoryId) e.category = 'יש לבחור קטגוריה'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) e.date = 'יש לבחור תאריך'
    if (notes.length > 1000) e.notes = 'ההערות ארוכות מדי (עד 1000 תווים)'
    setErrors(e)
    if (Object.keys(e).length > 0 || !parsed) return null
    return {
      description: desc,
      amountAgorot: parsed,
      payerId,
      categoryId,
      expenseDate: date,
      notes: notes.trim() || null,
    }
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault()
    const input = validate()
    if (!input) return
    try {
      const result = await save.run(input)
      if (!result) return
      toast(isEdit ? 'ההוצאה עודכנה' : 'ההוצאה נוספה')
      await refresh()
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
      if (errorCode(err) === 'expense_changed_by_someone_else' || errorCode(err) === 'expense_not_found') {
        await refresh()
        onClose()
      }
    }
  }

  async function onDelete() {
    try {
      await remove.run()
      toast('ההוצאה נמחקה')
      await refresh()
      setConfirmDelete(false)
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  async function onAddCategory() {
    const name = (newCategory ?? '').trim()
    if (!name) return
    try {
      const r = await createCategory.run(name)
      if (!r) return
      await refresh()
      setCategoryId(r.category_id)
      setNewCategory(null)
      toast(`הקטגוריה "${name}" נוספה`)
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={isEdit ? 'עריכת הוצאה' : 'הוספת הוצאה'}
        footer={
          <div className="flex w-full flex-wrap items-center gap-2">
            {isEdit && (
              <Button
                variant="ghost"
                className="text-negative hover:bg-red-50"
                onClick={() => setConfirmDelete(true)}
                icon={<Trash2 className="size-4" />}
              >
                מחיקה
              </Button>
            )}
            <div className="ms-auto flex gap-2">
              <Button variant="secondary" onClick={onClose}>
                ביטול
              </Button>
              <Button type="submit" form="expense-form" disabled={save.pending}>
                {save.pending ? 'שומר…' : 'שמירה'}
              </Button>
            </div>
          </div>
        }
      >
        <form id="expense-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <TextField
            label="סכום (₪)"
            inputMode="decimal"
            dir="ltr"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={errors.amount}
            className="[&_input]:h-14 [&_input]:text-2xl [&_input]:font-bold [&_input]:text-end"
            autoFocus={!isEdit}
          />

          {parsed && shareCount > 0 && (
            <p className="-mt-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
              {shareCount === 1 ? (
                'ההוצאה כולה על משתתף אחד.'
              ) : (
                <>
                  יתחלק בין {shareCount} משתתפים – <span className="num font-semibold">{formatAgorot(parts[parts.length - 1]!)}</span>{' '}
                  לכל אחד
                  {parts[0] !== parts[parts.length - 1] && ' (חלק מהמשתתפים יחויבו באגורה נוספת, כדי שהסכום יתחלק בדיוק)'}.
                </>
              )}
            </p>
          )}

          <TextField
            label="תיאור"
            placeholder="לדוגמה: קניות בסופר"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={120}
            error={errors.description}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={ids.payer} className="text-sm font-medium">
                מי שילם
              </label>
              <select id={ids.payer} value={payerId} onChange={(e) => setPayerId(e.target.value)} className={selectClass}>
                {payers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                    {p.id === me.id ? ' (אני)' : ''}
                    {!p.is_active ? ' (הוסר/ה)' : ''}
                  </option>
                ))}
              </select>
              {errors.payer && <p className="text-sm text-negative">{errors.payer}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={ids.date} className="text-sm font-medium">
                תאריך
              </label>
              <input
                id={ids.date}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={selectClass}
              />
              {errors.date && <p className="text-sm text-negative">{errors.date}</p>}
            </div>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">קטגוריה</legend>
            <div className="flex flex-wrap gap-2">
              {state.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={categoryId === c.id}
                  onClick={() => setCategoryId(c.id)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
                    categoryId === c.id
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-line bg-surface hover:bg-brand-50',
                  )}
                >
                  <CategoryIcon name={c.name} />
                  {c.name}
                </button>
              ))}
              {newCategory === null && (
                <button
                  type="button"
                  onClick={() => setNewCategory('')}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-dashed border-line px-3 text-sm text-ink-muted hover:bg-brand-50"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  קטגוריה חדשה
                </button>
              )}
            </div>
            {newCategory !== null && (
              <div className="mt-2 flex items-end gap-2">
                <TextField
                  label="שם הקטגוריה החדשה"
                  value={newCategory}
                  maxLength={30}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void onAddCategory()
                    }
                  }}
                  className="flex-1"
                  autoFocus
                />
                <Button size="md" onClick={onAddCategory} disabled={createCategory.pending || !newCategory.trim()}>
                  הוספה
                </Button>
                <Button size="md" variant="secondary" onClick={() => setNewCategory(null)}>
                  ביטול
                </Button>
              </div>
            )}
            {errors.category && <p className="mt-1 text-sm text-negative">{errors.category}</p>}
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.notes} className="text-sm font-medium">
              הערות <span className="font-normal text-ink-muted">(לא חובה)</span>
            </label>
            <textarea
              id={ids.notes}
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={cn(selectClass, 'h-auto py-2')}
            />
            {errors.notes && <p className="text-sm text-negative">{errors.notes}</p>}
          </div>

          {isEdit && (
            <Notice>
              ההוצאה מתחלקת בין {shareCount} המשתתפים שלה. שינוי בה יעדכן מיד את היתרות של כולם.
            </Notice>
          )}
        </form>
      </Dialog>

      {isEdit && (
        <ConfirmDialog
          open={confirmDelete}
          title="למחוק את ההוצאה?"
          confirmLabel="מחיקה"
          danger
          pending={remove.pending}
          onConfirm={onDelete}
          onClose={() => setConfirmDelete(false)}
        >
          <p>
            ההוצאה "{expense.description}" על סך <Money agorot={expense.amount_agorot} className="font-semibold" /> תימחק,
            והיתרות של כל המשתתפים יחושבו מחדש. הפעולה תירשם ביומן הפעילות.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
