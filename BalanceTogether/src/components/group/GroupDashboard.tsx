import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowLeftRight, ChartColumn, Clock, Plus, Receipt, Repeat, Send, Share2, Wallet } from 'lucide-react'
import { Button, buttonClasses, Card, IconBadge, Money, Notice } from '@/components/ui'
import { balanceOf, formatDate, participantName, totalExpenses } from '@/lib/groupSelectors'
import type { Expense } from '@/types/domain'
import { cn } from '@/utils/cn'
import { AccessNotice } from './AccessNotice'
import { ExpenseFormDialog } from './ExpenseFormDialog'
import { ExpensesCard } from './ExpensesCard'
import { useGroup } from './GroupContext'
import { NotificationBell } from './NotificationBell'
import { ParticipantsCard } from './ParticipantsCard'
import { ReportTransferDialog, type TransferDraft } from './ReportTransferDialog'
import { PendingTransfersCard, TransfersHistoryCard } from './TransferCards'

export function GroupDashboard({ onShare }: { onShare: () => void }) {
  const { token, state, me, switchIdentity } = useGroup()
  // undefined = closed, null = new expense, Expense = editing. `formKey` remounts the form fresh.
  const [editing, setEditing] = useState<Expense | null | undefined>(undefined)
  const [formKey, setFormKey] = useState(0)
  const openForm = (e: Expense | null) => {
    setFormKey((k) => k + 1)
    setEditing(e)
  }
  const [transferDraft, setTransferDraft] = useState<TransferDraft | null>(null)
  const openTransfer = (draft: TransferDraft) => {
    setFormKey((k) => k + 1)
    setTransferDraft(draft)
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{state.group.name}</h1>
          <p className="mt-1 text-sm text-ink-muted">נוצרה ב־{formatDate(state.group.created_at)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={switchIdentity}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm hover:bg-brand-50"
            title="החלפת המשתתף שבשמו את/ה פועל/ת במכשיר הזה"
          >
            <span>
              אני: <strong className="font-semibold">{me.display_name}</strong>
            </span>
            <Repeat className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="sr-only">החלפה</span>
          </button>
          <Link to={`/g/reports#${token}`} className={buttonClasses('secondary', 'sm')}>
            <ChartColumn className="size-4" aria-hidden="true" />
            דוחות
          </Link>
          <Button size="sm" variant="secondary" onClick={onShare} icon={<Share2 className="size-4" />}>
            שיתוף קישור
          </Button>
          {me.is_active && (
            <Button size="sm" onClick={() => openForm(null)} icon={<Plus className="size-4" />} className="hidden sm:inline-flex">
              הוספת הוצאה
            </Button>
          )}
        </div>
      </div>

      {!me.is_active && (
        <Notice kind="warning" className="mb-6">
          הוסרת מהקבוצה. אפשר עדיין לצפות בנתונים ולהסדיר חובות פתוחים.
        </Notice>
      )}

      <SummaryCards />

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <PendingTransfersCard />
          <SettlementCard onReport={openTransfer} />
          <ExpensesCard onAdd={() => openForm(null)} onEdit={openForm} />
          <TransfersHistoryCard />
        </div>
        <div className="flex flex-col gap-6">
          <ParticipantsCard />
          <AccessNotice />
        </div>
      </div>

      {/* Floating add button on phones */}
      {me.is_active && (
        <button
          type="button"
          onClick={() => openForm(null)}
          aria-label="הוספת הוצאה"
          className="fixed bottom-5 start-5 z-20 inline-flex size-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg shadow-brand-700/30 hover:bg-brand-800 sm:hidden"
        >
          <Plus className="size-7" aria-hidden="true" />
        </button>
      )}

      {editing !== undefined && <ExpenseFormDialog key={formKey} expense={editing} onClose={() => setEditing(undefined)} />}
      {transferDraft && <ReportTransferDialog key={formKey} draft={transferDraft} onClose={() => setTransferDraft(null)} />}
    </div>
  )
}

function SummaryCards() {
  const { state, me } = useGroup()
  const mine = balanceOf(state, me.id)

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card className="flex items-center gap-4">
        <IconBadge>
          <Wallet className="size-5" />
        </IconBadge>
        <div>
          <p className="text-sm text-ink-muted">סך ההוצאות</p>
          <Money agorot={totalExpenses(state)} className="text-2xl font-bold" />
        </div>
      </Card>
      <Card className="flex items-center gap-4">
        <IconBadge>
          <Receipt className="size-5" />
        </IconBadge>
        <div>
          <p className="text-sm text-ink-muted">מספר הוצאות</p>
          <p className="num text-2xl font-bold">{state.expenses.length}</p>
        </div>
      </Card>
      <Card
        className={cn(
          'flex flex-col justify-center',
          mine > 0 && 'border-green-200 bg-green-50',
          mine < 0 && 'border-red-200 bg-red-50',
        )}
      >
        <p className="text-sm text-ink-muted">המאזן שלי</p>
        {mine === 0 ? (
          <p className="text-2xl font-bold">מאוזן</p>
        ) : mine > 0 ? (
          <p className="text-2xl font-bold text-positive">
            מגיע לך <Money agorot={mine} />
          </p>
        ) : (
          <p className="text-2xl font-bold text-negative">
            עליך להעביר <Money agorot={-mine} />
          </p>
        )}
      </Card>
    </div>
  )
}

function SettlementCard({ onReport }: { onReport: (draft: TransferDraft) => void }) {
  const { state, me } = useGroup()
  const pendingFromMe = (toId: string) =>
    state.transfers
      .filter((t) => t.status === 'pending' && t.from_id === me.id && t.to_id === toId)
      .reduce((sum, t) => sum + t.amount_agorot, 0)

  return (
    <Card>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">מי חייב למי</h2>
        <Button variant="ghost" size="sm" onClick={() => onReport({})} icon={<ArrowLeftRight className="size-4" />}>
          דיווח על העברה
        </Button>
      </div>
      <p className="mb-4 text-sm text-ink-muted">מספר ההעברות הקטן ביותר שמאזן את כולם. נספרות רק העברות שאושרו.</p>
      {state.suggestions.length === 0 ? (
        <p className="rounded-xl bg-canvas p-4 text-center text-ink-muted">כולם מאוזנים – אין חובות פתוחים.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.suggestions.map((s) => {
            const iPay = s.from_participant === me.id
            const involvesMe = iPay || s.to_participant === me.id
            const waiting = iPay ? pendingFromMe(s.to_participant) : 0
            return (
              <li
                key={`${s.from_participant}-${s.to_participant}`}
                className={cn('rounded-xl border p-3', involvesMe ? 'border-brand-200 bg-brand-50' : 'border-line')}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{participantName(state, s.from_participant)}</span>
                  <ArrowLeft className="size-4 text-ink-muted" aria-label="מעביר/ה ל" />
                  <span className="font-medium">{participantName(state, s.to_participant)}</span>
                  <Money agorot={s.amount_agorot} className="ms-auto font-bold" />
                </div>
                {iPay && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => onReport({ toId: s.to_participant, amountAgorot: s.amount_agorot })}
                      icon={<Send className="size-4" />}
                    >
                      דיווחתי על העברה
                    </Button>
                    {waiting > 0 && (
                      <span className="inline-flex items-center gap-1 text-sm text-warning">
                        <Clock className="size-4" aria-hidden="true" />
                        כבר דיווחת על <Money agorot={waiting} /> – ממתין לאישור
                      </span>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
