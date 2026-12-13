import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import { Button, Card, TextField, useToast } from '@/components/ui'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { errorMessage } from '@/lib/errors'
import { groupPath, saveGroup } from '@/lib/savedGroups'
import { api } from '@/services/api'

export function CreateGroupCard() {
  const navigate = useNavigate()
  const toast = useToast()
  const [groupName, setGroupName] = useState('')
  const [myName, setMyName] = useState('')
  const [errors, setErrors] = useState<{ group?: string; me?: string }>({})
  const create = useAsyncAction(api.createGroup)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const g = groupName.trim()
    const m = myName.trim()
    const next = {
      group: !g ? 'יש להזין שם לקבוצה' : g.length > 80 ? 'השם ארוך מדי (עד 80 תווים)' : undefined,
      me: !m ? 'יש להזין את השם שלך' : m.length > 40 ? 'השם ארוך מדי (עד 40 תווים)' : undefined,
    }
    setErrors(next)
    if (next.group || next.me) return

    try {
      const result = await create.run(g, m)
      if (!result) return
      saveGroup({ token: result.token, name: g, participantId: result.participant_id })
      void navigate(groupPath(result.token), { state: { justCreated: true } })
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <Card>
      <h2 className="mb-4 text-xl font-bold">יצירת קבוצה חדשה</h2>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label="שם הקבוצה"
          placeholder="לדוגמה: טיול לצפון"
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          maxLength={80}
          error={errors.group}
        />
        <TextField
          label="השם שלך"
          placeholder="כך יראו אותך חברי הקבוצה"
          value={myName}
          onChange={(e) => setMyName(e.target.value)}
          maxLength={40}
          autoComplete="nickname"
          error={errors.me}
        />
        <Button type="submit" size="lg" disabled={create.pending} icon={<Plus className="size-5" />}>
          {create.pending ? 'יוצר קבוצה…' : 'יצירת קבוצה'}
        </Button>
      </form>
    </Card>
  )
}
