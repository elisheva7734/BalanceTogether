import { useState } from 'react'
import { ArrowLeft, Check, Clock, Lock, X } from 'lucide-react'
import { Button, Card, ConfirmDialog, Money, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { formatDate, participantName } from '@/lib/groupSelectors'
import { api } from '@/services/api'
import type { Transfer, TransferStatus } from '@/types/domain'
import { cn } from '@/utils/cn'
import { useGroup } from './GroupContext'

type Action = 'confirm' | 'reject' | 'cancel'

/** Pending transfers, with the actions allowed to the current participant. */
export function PendingTransfersCard() {
  const { token, state, me, refresh } = useGroup()
  const toast = useToast()
  const [pendingAction, setPendingAction] = useState<{ action: Action; transfer: Transfer } | null>(null)

  const act = useAsyncAction(async (action: Action, id: string) => {
    if (action === 'confirm') return api.confirmTransfer(token, me.id, id)
    if (action === 'reject') return api.rejectTransfer(token, me.id, id)
    return api.cancelTransfer(token, me.id, id)
  })

  const pending = state.transfers.filter((t) => t.status === 'pending')
  if (pending.length === 0) return null

  async function run() {
    if (!pendingAction) return
    const { action, transfer } = pendingAction
    try {
      await act.run(action, transfer.id)
      toast(
        action === 'confirm' ? 'קבלת הכסף אושרה. היתרות עודכנו.' : action === 'reject' ? 'הדיווח נדחה.' : 'הדיווח בוטל.',
      )
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
    setPendingAction(null)
    await refresh()
  }

  const t = pendingAction?.transfer
  const from = t ? participantName(state, t.from_id) : ''
  const dialog = {
    confirm: { title: 'לאשר קבלת כסף?', label: 'כן, קיבלתי', danger: false },
    reject: { title: 'לדחות את הדיווח?', label: 'לא קיבלתי', danger: true },
    cancel: { title: 'לבטל את הדיווח?', label: 'ביטול הדיווח', danger: true },
  }[pendingAction?.action ?? 'confirm']

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">ממתינות לאישור</h2>
      <p className="mb-4 text-sm text-ink-muted">העברות שדווחו ועדיין לא אושרו על ידי המקבל. הן לא משנות את היתרות.</p>
      <ul className="flex flex-col gap-2">
        {pending.map((tr) => {
          const iAmRecipient = tr.to_id === me.id
          const iAmSender = tr.from_id === me.id
          return (
            <li
              key={tr.id}
              className={cn(
                'rounded-xl border p-3',
                iAmRecipient ? 'border-amber-300 bg-amber-50' : 'border-amber-200 bg-amber-50/50',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Clock className="size-4 text-warning" aria-hidden="true" />
                <span className="font-medium">{participantName(state, tr.from_id)}</span>
                <ArrowLeft className="size-4 text-ink-muted" aria-label="ל" />
                <span className="font-medium">{participantName(state, tr.to_id)}</span>
                <Money agorot={tr.amount_agorot} className="ms-auto font-bold" />
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                דווח ב־{formatDate(tr.reported_at)}
                {tr.note && ` · ${tr.note}`}
              </p>
              {(iAmRecipient || iAmSender) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {iAmRecipient && (
                    <>
                      <Button size="sm" onClick={() => setPendingAction({ action: 'confirm', transfer: tr })} icon={<Check className="size-4" />}>
                        אישור קבלת כסף
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setPendingAction({ action: 'reject', transfer: tr })} icon={<X className="size-4" />}>
                        לא קיבלתי
                      </Button>
                    </>
                  )}
                  {iAmSender && (
                    <Button size="sm" variant="secondary" onClick={() => setPendingAction({ action: 'cancel', transfer: tr })}>
                      ביטול דיווח
                    </Button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <ConfirmDialog
        open={pendingAction !== null}
        title={dialog.title}
        confirmLabel={dialog.label}
        danger={dialog.danger}
        pending={act.pending}
        onConfirm={run}
        onClose={() => setPendingAction(null)}
      >
        {t && pendingAction?.action === 'confirm' && (
          <p>
            לאשר שקיבלת <Money agorot={t.amount_agorot} className="font-semibold" /> מ{from}? לאחר האישור ההעברה נחשבת
            להושלמה, היתרות מתעדכנות, <strong>ולא ניתן לבטל או לשנות אותה</strong>.
          </p>
        )}
        {t && pendingAction?.action === 'reject' && (
          <p>
            הדיווח של {from} על <Money agorot={t.amount_agorot} className="font-semibold" /> יסומן כ"נדחה" ולא ישפיע על
            היתרות. כדאי לברר עם {from} מה קרה.
          </p>
        )}
        {t && pendingAction?.action === 'cancel' && (
          <p>
            הדיווח על <Money agorot={t.amount_agorot} className="font-semibold" /> ל{participantName(state, t.to_id)}{' '}
            יבוטל ולא ישפיע על היתרות.
          </p>
        )}
      </ConfirmDialog>
    </Card>
  )
}

const STATUS: Record<Exclude<TransferStatus, 'pending'>, { label: string; className: string }> = {
  confirmed: { label: 'אושרה', className: 'bg-green-100 text-green-800' },
  rejected: { label: 'נדחתה', className: 'bg-canvas text-ink-muted' },
  cancelled: { label: 'בוטלה', className: 'bg-canvas text-ink-muted line-through' },
}

/** Completed, rejected and cancelled transfers. Confirmed ones are permanent. */
export function TransfersHistoryCard() {
  const { state, me } = useGroup()
  const [onlyMine, setOnlyMine] = useState(false)
  const done = state.transfers.filter(
    (t) => t.status !== 'pending' && (!onlyMine || t.from_id === me.id || t.to_id === me.id),
  )
  if (state.transfers.every((t) => t.status === 'pending')) return null

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">היסטוריית העברות</h2>
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="size-4 accent-brand-700" />
          רק שלי
        </label>
      </div>
      {done.length === 0 ? (
        <p className="rounded-xl bg-canvas p-4 text-center text-ink-muted">אין העברות להצגה.</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {done.map((t) => {
            const s = STATUS[t.status as Exclude<TransferStatus, 'pending'>]
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-3">
                <span className="font-medium">{participantName(state, t.from_id)}</span>
                <ArrowLeft className="size-4 text-ink-muted" aria-label="ל" />
                <span className="font-medium">{participantName(state, t.to_id)}</span>
                <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', s.className)}>
                  {t.status === 'confirmed' && <Lock className="size-3" aria-hidden="true" />}
                  {s.label}
                </span>
                <span className="ms-auto text-end">
                  <Money agorot={t.amount_agorot} className={cn('block font-semibold', t.status !== 'confirmed' && 'text-ink-muted')} />
                  <span className="block text-xs text-ink-muted">{t.resolved_at && formatDate(t.resolved_at)}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
