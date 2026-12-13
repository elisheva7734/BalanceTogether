import { useEffect, useState } from 'react'
import { Button, Dialog, Money, Notice, Spinner, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { participantName } from '@/lib/groupSelectors'
import { api } from '@/services/api'
import type { Participant, RemovalPreview } from '@/types/domain'
import { useGroup } from './GroupContext'

interface Props {
  participant: Participant | null
  onClose: () => void
}

/** Confirms removal after showing its effect, as calculated by the server. */
export function RemoveParticipantDialog({ participant, onClose }: Props) {
  const { token, state, me, refresh } = useGroup()
  const toast = useToast()
  const [preview, setPreview] = useState<RemovalPreview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const remove = useAsyncAction((id: string) => api.removeParticipant(token, id, me.id))

  useEffect(() => {
    if (!participant) return
    let cancelled = false
    setPreview(null)
    setLoadError(null)
    api
      .previewRemoveParticipant(token, participant.id)
      .then((p) => !cancelled && setPreview(p))
      .catch((err: unknown) => !cancelled && setLoadError(errorMessage(err)))
    return () => {
      cancelled = true
    }
  }, [participant, token])

  async function confirm() {
    if (!participant) return
    try {
      await remove.run(participant.id)
      toast(`${participant.display_name} הוסר/ה מהקבוצה`)
      await refresh()
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const name = participant?.display_name ?? ''
  const balance = preview?.balance.balance_agorot ?? 0

  return (
    <Dialog
      open={participant !== null}
      onClose={onClose}
      title={`להסיר את ${name} מהקבוצה?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            ביטול
          </Button>
          <Button
            onClick={confirm}
            disabled={!preview || preview.is_last_active || remove.pending}
            className="bg-negative hover:bg-red-800"
          >
            {remove.pending ? 'מסיר…' : 'הסרה'}
          </Button>
        </>
      }
    >
      {loadError ? (
        <Notice kind="warning">{loadError}</Notice>
      ) : !preview ? (
        <div className="flex justify-center py-6 text-brand-700">
          <Spinner className="size-6" />
        </div>
      ) : preview.is_last_active ? (
        <Notice kind="warning">אי אפשר להסיר את המשתתף הפעיל האחרון בקבוצה.</Notice>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-canvas p-3">
            {balance === 0 ? (
              <p>ל{name} אין יתרה פתוחה.</p>
            ) : balance < 0 ? (
              <p>
                ל{name} חוב פתוח של <Money agorot={-balance} className="font-semibold text-negative" />.
              </p>
            ) : (
              <p>
                ל{name} מגיעים <Money agorot={balance} className="font-semibold text-positive" />.
              </p>
            )}
            {preview.open_settlements.length > 0 && (
              <ul className="mt-2 text-sm text-ink-muted">
                {preview.open_settlements.map((s) => (
                  <li key={`${s.from_participant}-${s.to_participant}`}>
                    {participantName(state, s.from_participant)} ← {participantName(state, s.to_participant)}:{' '}
                    <Money agorot={s.amount_agorot} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            <li>היתרה לא תשתנה ותישאר פתוחה עד להסדרה.</li>
            <li>{name} ימשיך/תמשיך להשתתף בהוצאות שכבר נרשמו, אך לא בהוצאות חדשות.</li>
            <li>כל ההיסטוריה – הוצאות והעברות – נשמרת.</li>
            {preview.pending_transfers > 0 && <li>יש {preview.pending_transfers} העברות שממתינות לאישור; הן יישארו פעילות.</li>}
          </ul>
        </div>
      )}
    </Dialog>
  )
}
