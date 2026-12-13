import { useState, type FormEvent } from 'react'
import { ChevronDown, UserMinus, UserPlus } from 'lucide-react'
import { Avatar, BalanceLabel, Button, Card, TextField, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { balanceOf } from '@/lib/groupSelectors'
import { api } from '@/services/api'
import type { Participant } from '@/types/domain'
import { useGroup } from './GroupContext'
import { RemoveParticipantDialog } from './RemoveParticipantDialog'

export function ParticipantsCard() {
  const { token, state, me, refresh } = useGroup()
  const toast = useToast()
  const [toRemove, setToRemove] = useState<Participant | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const add = useAsyncAction((n: string) => api.addParticipant(token, n, me.id))

  const active = state.participants.filter((p) => p.is_active)
  const removed = state.participants.filter((p) => !p.is_active)

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('יש להזין שם')
    setError(undefined)
    try {
      await add.run(trimmed)
      toast(`${trimmed} נוסף/ה לקבוצה`)
      setName('')
      setAdding(false)
      await refresh()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">משתתפים ({active.length})</h2>
        {me.is_active && !adding && (
          <Button variant="ghost" size="sm" onClick={() => setAdding(true)} icon={<UserPlus className="size-4" />}>
            הוספה
          </Button>
        )}
      </div>

      {adding && (
        <form onSubmit={onAdd} noValidate className="mb-4 flex flex-col gap-2 rounded-xl bg-canvas p-3">
          <TextField
            label="שם המשתתף החדש"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            error={error}
            autoFocus
            hint="המשתתף יחולק גם בהוצאות שכבר נרשמו."
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={add.pending}>
              {add.pending ? 'מוסיף…' : 'הוספה'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setAdding(false)}>
              ביטול
            </Button>
          </div>
        </form>
      )}

      <ul className="divide-y divide-line/70">
        {active.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={p.display_name} seed={p.id} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {p.display_name}
                {p.id === me.id && <span className="ms-1.5 text-xs font-normal text-ink-muted">(אני)</span>}
              </p>
              <BalanceLabel agorot={balanceOf(state, p.id)} className="text-sm" />
            </div>
            {me.is_active && active.length > 1 && (
              <button
                type="button"
                onClick={() => setToRemove(p)}
                aria-label={`הסרת ${p.display_name}`}
                className="rounded-lg p-2 text-ink-muted hover:bg-red-50 hover:text-negative"
              >
                <UserMinus className="size-4" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {removed.length > 0 && (
        <details className="group mt-3 border-t border-line pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-ink-muted">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            משתתפים שהוסרו ({removed.length})
          </summary>
          <ul className="mt-2 divide-y divide-line/70">
            {removed.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 opacity-75">
                <Avatar name={p.display_name} seed={p.id} muted />
                <div className="min-w-0 flex-1">
                  <p className="truncate">{p.display_name}</p>
                  <BalanceLabel agorot={balanceOf(state, p.id)} className="text-sm" />
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      <RemoveParticipantDialog participant={toRemove} onClose={() => setToRemove(null)} />
    </Card>
  )
}
