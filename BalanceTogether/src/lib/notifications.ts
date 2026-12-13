import type { Agorot, AppNotification, GroupState } from '@/types/domain'
import { formatAgorot } from '@/utils/money'

export type NotificationTone = 'expense' | 'people' | 'transfer' | 'success' | 'warning'

export interface NotificationView {
  text: string
  tone: NotificationTone
  /** The recipient's own balance change caused by this event, when there was one. */
  balance?: { before: Agorot; after: Agorot }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** Turns a stored notification into a Hebrew sentence, using current participant names. */
export function describeNotification(n: AppNotification, state: GroupState): NotificationView {
  const p = n.payload
  const name = (id: unknown) => state.participants.find((x) => x.id === id)?.display_name ?? 'משתתף'
  const amount = num(p.amount_agorot)
  const money = amount !== undefined ? formatAgorot(amount) : ''
  const actor = name(p.actor_id)
  const description = str(p.description)

  const before = num(p.balance_before)
  const after = num(p.balance_after)
  const balance = after !== undefined && before !== after ? { before: before ?? 0, after } : undefined

  switch (n.type) {
    case 'expense_added':
      return { text: `${actor} הוסיף/ה הוצאה: ${description} (${money})`, tone: 'expense', balance }
    case 'expense_updated':
      return { text: `${actor} עדכן/ה את ההוצאה "${description}" (${money})`, tone: 'expense', balance }
    case 'expense_deleted':
      return { text: `${actor} מחק/ה את ההוצאה "${description}" (${money})`, tone: 'expense', balance }
    case 'participant_joined': {
      const joined = str(p.display_name) || name(p.participant_id)
      const byOther = p.actor_id && p.actor_id !== p.participant_id
      return {
        text: byOther ? `${actor} הוסיף/ה את ${joined} לקבוצה` : `${joined} הצטרף/ה לקבוצה`,
        tone: 'people',
        balance,
      }
    }
    case 'participant_removed':
      return { text: `${actor} הסיר/ה את ${str(p.display_name) || name(p.participant_id)} מהקבוצה`, tone: 'people' }
    case 'transfer_reported':
      return { text: `${name(p.from_id)} דיווח/ה על העברה של ${money} אלייך – ממתין לאישורך`, tone: 'transfer' }
    case 'transfer_confirmed':
      return { text: `${name(p.to_id)} אישר/ה קבלת ${money} – ההעברה הושלמה`, tone: 'success', balance }
    case 'transfer_rejected':
      return { text: `${name(p.to_id)} סימן/ה שלא קיבל/ה את ההעברה של ${money}`, tone: 'warning' }
    case 'transfer_cancelled':
      return { text: `${name(p.from_id)} ביטל/ה את הדיווח על העברה של ${money}`, tone: 'warning' }
    case 'debt_reminder':
      return { text: `יש לך יתרת חוב של ${money} שטרם הוסדרה`, tone: 'warning' }
  }
}

const rtf = new Intl.RelativeTimeFormat('he', { numeric: 'auto' })
const dateFmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' })

/** "לפני 5 דקות", "אתמול", or a date for anything older than a week. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return 'עכשיו'
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 7 * 86400) return rtf.format(Math.round(seconds / 86400), 'day')
  return dateFmt.format(new Date(iso))
}
