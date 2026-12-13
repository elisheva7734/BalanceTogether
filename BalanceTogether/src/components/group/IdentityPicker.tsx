import { useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { Avatar, Button, Card, TextField, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { api } from '@/services/api'
import type { GroupState, JoinResult } from '@/types/domain'
import { AccessNotice } from './AccessNotice'

interface Props {
  token: string
  state: GroupState
  onChoose: (participantId: string) => void
  onJoined: (result: JoinResult) => Promise<void>
}

/** "Who are you?" — pick an existing participant or join the group with a new name. */
export function IdentityPicker({ token, state, onChoose, onJoined }: Props) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const join = useAsyncAction((displayName: string) => api.addParticipant(token, displayName))
  const active = state.participants.filter((p) => p.is_active)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('יש להזין שם')
    if (trimmed.length > 40) return setError('השם ארוך מדי (עד 40 תווים)')
    setError(undefined)
    try {
      const result = await join.run(trimmed)
      if (result) await onJoined(result)
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:py-14">
      <p className="mb-1 text-center text-sm font-medium text-brand-700">{state.group.name}</p>
      <h1 className="mb-6 text-center text-3xl font-extrabold">מי את/ה?</h1>

      {active.length > 0 && (
        <Card className="mb-4 p-2 sm:p-2">
          <ul className="divide-y divide-line/70">
            {active.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onChoose(p.id)}
                  className="flex w-full items-center gap-3 rounded-xl p-3 text-start transition-colors hover:bg-brand-50"
                >
                  <Avatar name={p.display_name} seed={p.id} />
                  <span className="text-lg font-medium">{p.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mb-4">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <h2 className="font-semibold">{active.length > 0 ? 'לא ברשימה? הצטרפות לקבוצה' : 'הצטרפות לקבוצה'}</h2>
          <TextField
            label="השם שיוצג לחברי הקבוצה"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="nickname"
            error={error}
          />
          <Button type="submit" disabled={join.pending} icon={<UserPlus className="size-4" />}>
            {join.pending ? 'מצרף…' : 'הצטרפות'}
          </Button>
        </form>
      </Card>

      <AccessNotice />
    </div>
  )
}
