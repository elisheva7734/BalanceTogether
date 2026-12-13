import { useId, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, FileSpreadsheet, Printer } from 'lucide-react'
import { BalanceLabel, Button, buttonClasses, Card, Money, Notice, useToast } from '@/components/ui'
import { useGroup } from '@/components/group/GroupContext'
import { formatDate, participantName } from '@/lib/groupSelectors'
import {
  buildGroupReport,
  buildPersonalReport,
  periodLabel,
  yearsWithData,
  type Period,
} from '@/lib/reports'
import { groupPath } from '@/lib/savedGroups'
import type { SettlementSuggestion, Transfer } from '@/types/domain'
import { cn } from '@/utils/cn'
import { todayLocal } from '@/utils/ids'
import { BalanceBars, RankedBars } from './Charts'

type Tab = 'personal' | 'group'

export function ReportsView() {
  const { token, state, me } = useGroup()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('personal')
  const [period, setPeriod] = useState<Period>({ kind: 'all' })
  const [exporting, setExporting] = useState(false)

  const group = useMemo(() => buildGroupReport(state, period), [state, period])
  const personal = useMemo(() => buildPersonalReport(state, me.id, period), [state, me.id, period])

  async function exportExcel() {
    setExporting(true)
    try {
      const { exportReportsToExcel } = await import('@/lib/exportExcel')
      await exportReportsToExcel({ state, period, group, personal, meId: me.id })
      toast('קובץ ה-Excel הורד')
    } catch (err) {
      if (import.meta.env.DEV) console.error(err)
      toast('לא הצלחנו ליצור את קובץ ה-Excel. נסו שוב.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
      {/* Shown only when printing / saving as PDF */}
      <div className="mb-4 hidden border-b border-line pb-3 print:block">
        <p className="text-sm">ביחד באיזון</p>
        <h1 className="text-2xl font-bold">
          {tab === 'personal' ? `דוח אישי – ${me.display_name}` : 'דוח קבוצתי'} · {state.group.name}
        </h1>
        <p className="text-sm">
          תקופה: {periodLabel(period)} · הופק ב־{formatDate(new Date().toISOString())}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link to={groupPath(token)} className="mb-1 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
            <ArrowRight className="size-4" aria-hidden="true" />
            חזרה לקבוצה
          </Link>
          <h1 className="text-2xl font-extrabold sm:text-3xl">דוחות · {state.group.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()} icon={<Printer className="size-4" />}>
            ייצוא PDF
          </Button>
          <Button size="sm" onClick={exportExcel} disabled={exporting} icon={<FileSpreadsheet className="size-4" />}>
            {exporting ? 'מכין קובץ…' : 'ייצוא Excel'}
          </Button>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-4 print:hidden">
        <div role="tablist" aria-label="סוג הדוח" className="inline-flex w-fit rounded-xl border border-line bg-surface p-1">
          {(['personal', 'group'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                'rounded-lg px-4 py-1.5 text-sm font-medium transition-colors',
                tab === t ? 'bg-brand-700 text-white' : 'text-ink-muted hover:bg-brand-50',
              )}
            >
              {t === 'personal' ? 'דוח אישי' : 'דוח קבוצתי'}
            </button>
          ))}
        </div>
        <PeriodFilter value={period} onChange={setPeriod} years={yearsWithData(state)} />
        <p className="text-xs text-ink-muted">
          ייצוא PDF פותח את חלון ההדפסה של הדפדפן – בחרו שם "שמירה כ-PDF" כיעד.
        </p>
      </div>

      {tab === 'personal' ? <PersonalTab report={personal} /> : <GroupTab report={group} />}
    </div>
  )
}

/* ---------------- Period filter ---------------- */

function PeriodFilter({ value, onChange, years }: { value: Period; onChange: (p: Period) => void; years: string[] }) {
  const ids = { month: useId(), year: useId(), from: useId(), to: useId() }
  const thisMonth = todayLocal().slice(0, 7)
  const inputClass = 'h-9 rounded-lg border border-line bg-surface px-2 text-sm'
  const chips: Array<{ kind: Period['kind']; label: string; make: () => Period }> = [
    { kind: 'all', label: 'כל התקופות', make: () => ({ kind: 'all' }) },
    { kind: 'month', label: 'חודש', make: () => ({ kind: 'month', month: thisMonth }) },
    { kind: 'year', label: 'שנה', make: () => ({ kind: 'year', year: years[0] ?? thisMonth.slice(0, 4) }) },
    { kind: 'range', label: 'טווח תאריכים', make: () => ({ kind: 'range', from: `${thisMonth}-01`, to: todayLocal() }) },
  ]

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.kind}
          type="button"
          aria-pressed={value.kind === c.kind}
          onClick={() => value.kind !== c.kind && onChange(c.make())}
          className={cn(
            'h-9 rounded-full border px-3 text-sm transition-colors',
            value.kind === c.kind ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-surface hover:bg-brand-50',
          )}
        >
          {c.label}
        </button>
      ))}

      {value.kind === 'month' && (
        <>
          <label htmlFor={ids.month} className="sr-only">חודש</label>
          <input id={ids.month} type="month" value={value.month} onChange={(e) => e.target.value && onChange({ kind: 'month', month: e.target.value })} className={inputClass} />
        </>
      )}
      {value.kind === 'year' && (
        <>
          <label htmlFor={ids.year} className="sr-only">שנה</label>
          <select id={ids.year} value={value.year} onChange={(e) => onChange({ kind: 'year', year: e.target.value })} className={inputClass}>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </>
      )}
      {value.kind === 'range' && (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor={ids.from}>מ־</label>
          <input id={ids.from} type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className={inputClass} />
          <label htmlFor={ids.to}>עד</label>
          <input id={ids.to} type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className={inputClass} />
        </span>
      )}
    </div>
  )
}

/* ---------------- Shared pieces ---------------- */

function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <Card className={cn('print:border print:shadow-none', tone === 'pos' && 'border-green-200 bg-green-50', tone === 'neg' && 'border-red-200 bg-red-50')}>
      <p className="text-sm text-ink-muted">{label}</p>
      <div className="mt-1 text-2xl font-bold">{children}</div>
    </Card>
  )
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <Card className="break-inside-avoid print:shadow-none">
      <h2 className="text-lg font-semibold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-canvas p-4 text-center text-sm text-ink-muted">{children}</p>
}

const th = 'py-2 text-start font-medium text-ink-muted'
const td = 'py-2'

function SettlementList({ items, empty }: { items: SettlementSuggestion[]; empty: string }) {
  const { state } = useGroup()
  if (items.length === 0) return <Empty>{empty}</Empty>
  return (
    <ul className="divide-y divide-line/70">
      {items.map((s) => (
        <li key={`${s.from_participant}-${s.to_participant}`} className="flex items-center gap-2 py-2">
          <span className="font-medium">{participantName(state, s.from_participant)}</span>
          <ArrowLeft className="size-4 text-ink-muted" aria-label="ל" />
          <span className="font-medium">{participantName(state, s.to_participant)}</span>
          <Money agorot={s.amount_agorot} className="ms-auto font-semibold" />
        </li>
      ))}
    </ul>
  )
}

function TransfersTable({ transfers, empty }: { transfers: Transfer[]; empty: string }) {
  const { state } = useGroup()
  if (transfers.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>תאריך</th>
            <th className={th}>ממי</th>
            <th className={th}>למי</th>
            <th className={cn(th, 'text-end')}>סכום</th>
          </tr>
        </thead>
        <tbody>
          {transfers.map((t) => (
            <tr key={t.id} className="border-b border-line/60 last:border-0">
              <td className={td}>{formatDate(t.resolved_at ?? t.reported_at)}</td>
              <td className={td}>{participantName(state, t.from_id)}</td>
              <td className={td}>{participantName(state, t.to_id)}</td>
              <td className={cn(td, 'text-end')}><Money agorot={t.amount_agorot} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------------- Personal report ---------------- */

function PersonalTab({ report }: { report: ReturnType<typeof buildPersonalReport> }) {
  const { state } = useGroup()
  const category = (id: string) => state.categories.find((c) => c.id === id)?.name ?? ''
  const b = report.balanceAgorot

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="שילמתי בתקופה"><Money agorot={report.paidAgorot} /></Stat>
        <Stat label="החלק שלי בתקופה"><Money agorot={report.shareAgorot} /></Stat>
        <Stat label="היתרה שלי היום" tone={b > 0 ? 'pos' : b < 0 ? 'neg' : undefined}>
          <BalanceLabel agorot={b} />
        </Stat>
      </div>
      <Notice>היתרה, "למי להעביר" ו"ממי לקבל" מציגים את המצב הנוכחי של כל התקופות. שאר הנתונים מסוננים לפי התקופה שנבחרה.</Notice>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="למי עליי להעביר">
          <SettlementList items={report.toPay} empty="אין לך חובות פתוחים." />
        </Section>
        <Section title="ממי אני אמור/ה לקבל">
          <SettlementList items={report.toReceive} empty="אף אחד לא חייב לך כסף." />
        </Section>
      </div>

      <Section title="ההוצאות שלי" subtitle="הוצאות ששילמתי או שאני שותף/ה בהן, והחלק שלי בכל אחת.">
        {report.expenses.length === 0 ? (
          <Empty>אין הוצאות בתקופה שנבחרה.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>תאריך</th>
                  <th className={th}>תיאור</th>
                  <th className={th}>קטגוריה</th>
                  <th className={th}>שילם/ה</th>
                  <th className={cn(th, 'text-end')}>סכום</th>
                  <th className={cn(th, 'text-end')}>החלק שלי</th>
                </tr>
              </thead>
              <tbody>
                {report.expenses.map(({ expense: e, myShareAgorot }) => (
                  <tr key={e.id} className="border-b border-line/60 last:border-0">
                    <td className={cn(td, 'whitespace-nowrap')}>{formatDate(e.expense_date)}</td>
                    <td className={td}>{e.description}</td>
                    <td className={td}>{category(e.category_id)}</td>
                    <td className={td}>{participantName(state, e.payer_id)}</td>
                    <td className={cn(td, 'text-end')}><Money agorot={e.amount_agorot} /></td>
                    <td className={cn(td, 'text-end font-semibold')}><Money agorot={myShareAgorot} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line font-semibold">
                  <td className={td} colSpan={5}>סה"כ החלק שלי</td>
                  <td className={cn(td, 'text-end')}><Money agorot={report.shareAgorot} /></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="העברות שהושלמו">
          <TransfersTable transfers={report.confirmed} empty="אין העברות שהושלמו בתקופה." />
        </Section>
        <Section title="העברות שממתינות לאישור">
          <TransfersTable transfers={report.pending} empty="אין העברות ממתינות." />
        </Section>
      </div>
    </div>
  )
}

/* ---------------- Group report ---------------- */

function GroupTab({ report }: { report: ReturnType<typeof buildGroupReport> }) {
  const { state, token } = useGroup()
  const balance = (id: string) => state.balances.find((b) => b.participant_id === id)?.balance_agorot ?? 0

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="סך ההוצאות בתקופה"><Money agorot={report.totalAgorot} /></Stat>
        <Stat label="מספר הוצאות בתקופה"><span className="num">{report.count}</span></Stat>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="הוצאות לפי קטגוריה">
          {report.byCategory.length === 0 ? (
            <Empty>אין הוצאות בתקופה שנבחרה.</Empty>
          ) : (
            <RankedBars
              caption="סכום ההוצאות בכל קטגוריה"
              data={report.byCategory.map((c) => ({
                key: c.categoryId,
                label: c.name,
                value: c.totalAgorot,
                detail: `${c.count} הוצאות`,
              }))}
            />
          )}
        </Section>
        <Section title="מי שילם כמה" subtitle="סכום ההוצאות ששילם כל משתתף בתקופה.">
          {report.totalAgorot === 0 ? (
            <Empty>אין הוצאות בתקופה שנבחרה.</Empty>
          ) : (
            <RankedBars
              caption="סכום ששילם כל משתתף"
              data={[...report.byParticipant]
                .filter((p) => p.paidAgorot > 0)
                .sort((a, b) => b.paidAgorot - a.paidAgorot)
                .map((p) => ({ key: p.participantId, label: p.name, value: p.paidAgorot }))}
            />
          )}
        </Section>
      </div>

      <Section title="שילם מול חלקו" subtitle="בתקופה שנבחרה. היתרה היא המצב הנוכחי, כולל העברות שאושרו.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>משתתף</th>
                <th className={cn(th, 'text-end')}>שילם/ה</th>
                <th className={cn(th, 'text-end')}>חלקו/ה</th>
                <th className={cn(th, 'text-end')}>יתרה נוכחית</th>
              </tr>
            </thead>
            <tbody>
              {report.byParticipant.map((p) => (
                <tr key={p.participantId} className="border-b border-line/60 last:border-0">
                  <td className={td}>
                    {p.name}
                    {!p.isActive && <span className="ms-1 text-xs text-ink-muted">(הוסר/ה)</span>}
                  </td>
                  <td className={cn(td, 'text-end')}><Money agorot={p.paidAgorot} /></td>
                  <td className={cn(td, 'text-end')}><Money agorot={p.shareAgorot} /></td>
                  <td className={cn(td, 'text-end')}><BalanceLabel agorot={balance(p.participantId)} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line font-semibold">
                <td className={td}>סה"כ</td>
                <td className={cn(td, 'text-end')}><Money agorot={report.totalAgorot} /></td>
                <td className={cn(td, 'text-end')}><Money agorot={report.byParticipant.reduce((s, p) => s + p.shareAgorot, 0)} /></td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="יתרות נוכחיות">
          <BalanceBars
            caption="יתרה נוכחית לכל משתתף"
            data={state.balances.map((b) => ({ key: b.participant_id, label: participantName(state, b.participant_id), value: b.balance_agorot }))}
          />
        </Section>
        <Section title="חובות בין המשתתפים" subtitle="ההעברות שיאזנו את כולם (מצב נוכחי).">
          <SettlementList items={state.suggestions} empty="כולם מאוזנים." />
        </Section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="העברות שהושלמו">
          <TransfersTable transfers={report.confirmed} empty="אין העברות שהושלמו בתקופה." />
        </Section>
        <Section title="העברות שממתינות לאישור">
          <TransfersTable transfers={report.pending} empty="אין העברות ממתינות." />
        </Section>
      </div>

      <p className="text-center text-xs text-ink-muted print:hidden">
        <Link to={groupPath(token)} className={buttonClasses('ghost', 'sm')}>חזרה לקבוצה</Link>
      </p>
    </div>
  )
}
