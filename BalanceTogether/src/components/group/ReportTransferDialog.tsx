import { useId, useState, type FormEvent } from 'react'
import { Button, Dialog, Notice, TextField, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { api } from '@/services/api'
import { newRequestId } from '@/utils/ids'
import { MAX_AGOROT, parseShekels } from '@/utils/money'
import { useGroup } from './GroupContext'

export interface TransferDraft {
  toId?: string
  amountAgorot?: number
}

const selectClass =
  'h-11 w-full rounded-xl border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20'

/** "I transferred money" — mount with a new `key` each time it opens. */
export function ReportTransferDialog({ draft, onClose }: { draft: TransferDraft; onClose: () => void }) {
  const { token, state, me, refresh } = useGroup()
  const toast = useToast()
  const toFieldId = useId()
  const [requestId] = useState(newRequestId)
  const [toId, setToId] = useState(draft.toId ?? '')
  const [amount, setAmount] = useState(draft.amountAgorot ? (draft.amountAgorot / 100).toFixed(2) : '')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ to?: string; amount?: string }>({})
  const report = useAsyncAction((to: string, agorot: number, n: string | null) =>
    api.reportTransfer(token, me.id, requestId, to, agorot, n),
  )

  // Anyone but me — removed participants too, so open debts can still be settled.
  const recipients = state.participants.filter((p) => p.id !== me.id)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const agorot = parseShekels(amount)
    const next = {
      to: toId ? undefined : 'יש לבחור למי הועבר הכסף',
      amount: !agorot ? 'יש להזין סכום חיובי' : agorot > MAX_AGOROT ? 'הסכום גבוה מדי' : undefined,
    }
    setErrors(next)
    if (next.to || next.amount || !agorot) return
    try {
      const r = await report.run(toId, agorot, note.trim() || null)
      if (!r) return
      toast('הדיווח נשלח. ההעברה תיחשב לאחר אישור המקבל.')
      await refresh()
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="דיווח על העברה"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            ביטול
          </Button>
          <Button type="submit" form="transfer-form" disabled={report.pending}>
            {report.pending ? 'שולח…' : 'דיווחתי על העברה'}
          </Button>
        </>
      }
    >
      <form id="transfer-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-ink-muted">
          מדווח/ת: <strong className="text-ink">{me.display_name}</strong>
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={toFieldId} className="text-sm font-medium">
            למי הועבר הכסף
          </label>
          <select id={toFieldId} value={toId} onChange={(e) => setToId(e.target.value)} className={selectClass}>
            <option value="" disabled>
              בחירת מקבל…
            </option>
            {recipients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name}
                {!p.is_active ? ' (הוסר/ה)' : ''}
              </option>
            ))}
          </select>
          {errors.to && <p className="text-sm text-negative">{errors.to}</p>}
        </div>
        <TextField
          label="סכום (₪)"
          inputMode="decimal"
          dir="ltr"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={errors.amount}
          className="[&_input]:text-end [&_input]:text-lg [&_input]:font-semibold"
        />
        <TextField
          label="הערה (לא חובה)"
          placeholder="לדוגמה: העברה בביט"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
        />
        <Notice>העברת הכסף עצמה נעשית מחוץ למערכת. הדיווח לא סוגר את החוב – רק אישור המקבל משלים את ההעברה.</Notice>
      </form>
    </Dialog>
  )
}
