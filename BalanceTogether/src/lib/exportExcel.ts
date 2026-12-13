import type { GroupState, Transfer } from '@/types/domain'
import { localDate, periodLabel, type GroupReport, type Period, type PersonalReport } from './reports'

const STATUS_LABEL: Record<Transfer['status'], string> = {
  pending: 'ממתינה לאישור',
  confirmed: 'אושרה',
  rejected: 'נדחתה',
  cancelled: 'בוטלה',
}

interface ExportArgs {
  state: GroupState
  period: Period
  group: GroupReport
  personal: PersonalReport
  meId: string
}

type Cell = string | number | Date | null

interface Column {
  header: string
  width: number
  money?: boolean
  date?: boolean
}

/** Builds a formatted, right-to-left Excel workbook of the reports and downloads it. */
export async function exportReportsToExcel({ state, period, group, personal, meId }: ExportArgs): Promise<void> {
  // Loaded only when needed — keeps the main app small.
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'ביחד באיזון'
  wb.created = new Date()

  const name = (id: string) => state.participants.find((p) => p.id === id)?.display_name ?? ''
  const category = (id: string) => state.categories.find((c) => c.id === id)?.name ?? ''
  const shekels = (agorot: number) => agorot / 100
  const asDate = (ymd: string) => new Date(`${ymd}T00:00:00`)

  function addSheet(title: string, columns: Column[], rows: Cell[][]) {
    const ws = wb.addWorksheet(title, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] })
    ws.columns = columns.map((c) => ({
      header: c.header,
      width: c.width,
      style: c.money ? { numFmt: '₪#,##0.00;-₪#,##0.00' } : c.date ? { numFmt: 'dd/mm/yyyy' } : {},
    }))
    ws.addRows(rows)
    const header = ws.getRow(1)
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }
    header.alignment = { vertical: 'middle', horizontal: 'right' }
    header.height = 22
    return ws
  }

  const me = name(meId)
  const summary = addSheet('סיכום', [{ header: 'נושא', width: 34 }, { header: 'ערך', width: 26 }], [
    ['קבוצה', state.group.name],
    ['תקופה', periodLabel(period)],
    ['הופק בתאריך', new Date()],
    ['סך ההוצאות בתקופה', shekels(group.totalAgorot)],
    ['מספר הוצאות בתקופה', group.count],
    [`${me} – שילם/ה בתקופה`, shekels(personal.paidAgorot)],
    [`${me} – חלקו/ה בתקופה`, shekels(personal.shareAgorot)],
    [`${me} – יתרה נוכחית (חיובי = מגיע, שלילי = חייב)`, shekels(personal.balanceAgorot)],
  ])
  for (const r of [4, 6, 7, 8]) summary.getCell(`B${r}`).numFmt = '₪#,##0.00;-₪#,##0.00'
  summary.getCell('B3').numFmt = 'dd/mm/yyyy hh:mm'

  addSheet(
    'הוצאות',
    [
      { header: 'תאריך', width: 12, date: true },
      { header: 'תיאור', width: 32 },
      { header: 'קטגוריה', width: 14 },
      { header: 'שילם/ה', width: 16 },
      { header: 'סכום', width: 14, money: true },
      { header: `חלק של ${me}`, width: 16, money: true },
      { header: 'הערות', width: 30 },
    ],
    group.expenses.map((e) => {
      const myShare = state.shares.find((s) => s.expense_id === e.id && s.participant_id === meId)?.share_agorot ?? 0
      return [asDate(e.expense_date), e.description, category(e.category_id), name(e.payer_id), shekels(e.amount_agorot), shekels(myShare), e.notes]
    }),
  )

  addSheet(
    'לפי קטגוריה',
    [
      { header: 'קטגוריה', width: 18 },
      { header: 'מספר הוצאות', width: 14 },
      { header: 'סכום', width: 16, money: true },
    ],
    group.byCategory.map((c) => [c.name, c.count, shekels(c.totalAgorot)]),
  )

  addSheet(
    'משתתפים',
    [
      { header: 'משתתף', width: 18 },
      { header: 'סטטוס', width: 10 },
      { header: 'שילם/ה בתקופה', width: 16, money: true },
      { header: 'חלקו/ה בתקופה', width: 16, money: true },
      { header: 'יתרה נוכחית', width: 16, money: true },
    ],
    group.byParticipant.map((p) => [
      p.name,
      p.isActive ? 'פעיל' : 'הוסר',
      shekels(p.paidAgorot),
      shekels(p.shareAgorot),
      shekels(state.balances.find((b) => b.participant_id === p.participantId)?.balance_agorot ?? 0),
    ]),
  )

  addSheet(
    'חובות פתוחים',
    [
      { header: 'מי מעביר', width: 18 },
      { header: 'למי', width: 18 },
      { header: 'סכום', width: 16, money: true },
    ],
    state.suggestions.map((s) => [name(s.from_participant), name(s.to_participant), shekels(s.amount_agorot)]),
  )

  addSheet(
    'העברות',
    [
      { header: 'תאריך', width: 12, date: true },
      { header: 'ממי', width: 18 },
      { header: 'למי', width: 18 },
      { header: 'סכום', width: 14, money: true },
      { header: 'סטטוס', width: 16 },
      { header: 'הערה', width: 26 },
    ],
    [...group.confirmed, ...group.pending].map((t) => [
      asDate(localDate(t.resolved_at ?? t.reported_at)),
      name(t.from_id),
      name(t.to_id),
      shekels(t.amount_agorot),
      STATUS_LABEL[t.status],
      t.note,
    ]),
  )

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const safeName = state.group.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'קבוצה'
  downloadBlob(blob, `${safeName} - דוח - ${localDate(new Date().toISOString())}.xlsx`)
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
