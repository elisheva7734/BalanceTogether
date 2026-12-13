import { useState } from 'react'
import { ArrowLeftRight, Bell, BellOff, CheckCheck, CircleCheck, Receipt, TriangleAlert, Users } from 'lucide-react'
import { Button, Dialog, Money } from '@/components/ui'
import { useNotifications } from '@/hooks/useNotifications'
import { balanceOf } from '@/lib/groupSelectors'
import { describeNotification, relativeTime, type NotificationTone } from '@/lib/notifications'
import { cn } from '@/utils/cn'
import { useGroup } from './GroupContext'

const TONES: Record<NotificationTone, { icon: typeof Bell; className: string }> = {
  expense: { icon: Receipt, className: 'bg-brand-50 text-brand-700' },
  people: { icon: Users, className: 'bg-sky-50 text-sky-700' },
  transfer: { icon: ArrowLeftRight, className: 'bg-amber-50 text-amber-700' },
  success: { icon: CircleCheck, className: 'bg-green-50 text-green-700' },
  warning: { icon: TriangleAlert, className: 'bg-amber-50 text-amber-700' },
}

/** Bell with unread counter, opening the notification center. */
export function NotificationBell() {
  const { token, state, me } = useGroup()
  const { unread_count, items, markRead } = useNotifications(token, me.id)
  const [open, setOpen] = useState(false)

  // Open debt: shown as a reminder at the top while it lasts (computed, not stored).
  const myBalance = balanceOf(state, me.id)
  const pendingFromMe = state.transfers
    .filter((t) => t.status === 'pending' && t.from_id === me.id)
    .reduce((sum, t) => sum + t.amount_agorot, 0)
  const unsettledDebt = myBalance < 0 ? -myBalance : 0

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread_count > 0 ? `התראות – ${unread_count} חדשות` : 'התראות'}
        className="relative inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-brand-50"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unread_count > 0 && (
          <span className="num absolute -end-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-negative px-1 text-[11px] font-bold leading-5 text-white">
            {unread_count > 99 ? '99+' : unread_count}
          </span>
        )}
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="התראות"
        footer={
          unread_count > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => void markRead()} icon={<CheckCheck className="size-4" />}>
              סימון הכול כנקרא
            </Button>
          ) : undefined
        }
      >
        {unsettledDebt > 0 && (
          <div className="mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-negative" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-semibold text-negative">
                יש לך יתרת חוב של <Money agorot={unsettledDebt} /> שטרם הוסדרה.
              </p>
              {pendingFromMe > 0 && (
                <p className="mt-0.5 text-ink-muted">
                  דיווחת על <Money agorot={pendingFromMe} /> שממתינים לאישור המקבל.
                </p>
              )}
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-ink-muted">
            <BellOff className="size-10 opacity-40" aria-hidden="true" />
            <p>אין התראות חדשות</p>
          </div>
        ) : (
          <ul className="-mx-2 flex max-h-[60vh] flex-col overflow-y-auto">
            {items.map((n) => {
              const view = describeNotification(n, state)
              const tone = TONES[view.tone]
              const Icon = tone.icon
              const unread = !n.read_at
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => unread && void markRead([n.id])}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-xl p-2 text-start transition-colors',
                      unread ? 'bg-brand-50/60 hover:bg-brand-50' : 'hover:bg-canvas',
                    )}
                  >
                    <span className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-full', tone.className)}>
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm', unread && 'font-semibold')}>{view.text}</span>
                      {view.balance && (
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          המאזן שלך: <Money agorot={view.balance.before} /> ← <Money agorot={view.balance.after} />
                        </span>
                      )}
                      <span className="mt-0.5 block text-xs text-ink-muted">{relativeTime(n.created_at)}</span>
                    </span>
                    {unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600" aria-label="לא נקראה" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Dialog>
    </>
  )
}
