import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Button, Card, Money } from '@/components/ui'
import { formatDate, participantName } from '@/lib/groupSelectors'
import type { Expense } from '@/types/domain'
import { CategoryIcon } from './CategoryIcon'
import { useGroup } from './GroupContext'

const PAGE = 10

export function ExpensesCard({ onAdd, onEdit }: { onAdd: () => void; onEdit: (e: Expense) => void }) {
  const { state, me } = useGroup()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  const categoryName = (id: string) => state.categories.find((c) => c.id === id)?.name ?? ''
  const myShare = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of state.shares) if (s.participant_id === me.id) map.set(s.expense_id, s.share_agorot)
    return map
  }, [state.shares, me.id])

  const q = query.trim()
  const filtered = q
    ? state.expenses.filter(
        (e) =>
          e.description.includes(q) ||
          participantName(state, e.payer_id).includes(q) ||
          categoryName(e.category_id).includes(q),
      )
    : state.expenses
  const visible = filtered.slice(0, shown)

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">הוצאות ({state.expenses.length})</h2>
        {me.is_active && (
          <Button size="sm" onClick={onAdd} icon={<Plus className="size-4" />}>
            הוספת הוצאה
          </Button>
        )}
      </div>

      {state.expenses.length > PAGE && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש לפי תיאור, משלם או קטגוריה"
            aria-label="חיפוש הוצאות"
            className="h-10 w-full rounded-xl border border-line bg-surface ps-9 pe-3 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
      )}

      {state.expenses.length === 0 ? (
        <div className="rounded-xl bg-canvas p-6 text-center">
          <p className="mb-3 text-ink-muted">עדיין לא נרשמו הוצאות בקבוצה.</p>
          {me.is_active && (
            <Button onClick={onAdd} icon={<Plus className="size-4" />}>
              הוספת ההוצאה הראשונה
            </Button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-canvas p-4 text-center text-ink-muted">לא נמצאו הוצאות מתאימות.</p>
      ) : (
        <>
          <ul className="divide-y divide-line/70">
            {visible.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => me.is_active && onEdit(e)}
                  disabled={!me.is_active}
                  className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-start transition-colors enabled:hover:bg-brand-50"
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <CategoryIcon name={categoryName(e.category_id)} className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.description}</span>
                    <span className="block text-sm text-ink-muted">
                      שילם/ה {participantName(state, e.payer_id)} · {formatDate(e.expense_date)}
                    </span>
                  </span>
                  <span className="text-end">
                    <Money agorot={e.amount_agorot} className="block font-semibold" />
                    {myShare.has(e.id) && (
                      <span className="block text-xs text-ink-muted">
                        חלקי <Money agorot={myShare.get(e.id)!} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setShown((n) => n + PAGE)}>
              הצגת עוד ({filtered.length - shown})
            </Button>
          )}
        </>
      )}
    </Card>
  )
}
