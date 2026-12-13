import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, X } from 'lucide-react'
import { Card } from '@/components/ui'
import { forgetGroup, groupPath, loadSavedGroups } from '@/lib/savedGroups'

/** Groups opened on this device (stored locally only). */
export function MyGroupsCard() {
  const [groups, setGroups] = useState(loadSavedGroups)
  if (groups.length === 0) return null

  return (
    <Card>
      <h2 className="mb-1 text-xl font-bold">הקבוצות שלי</h2>
      <p className="mb-3 text-sm text-ink-muted">קבוצות שנפתחו במכשיר הזה.</p>
      <ul className="divide-y divide-line/70">
        {groups.map((g) => (
          <li key={g.token} className="flex items-center gap-2">
            <Link
              to={groupPath(g.token)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2 py-3 hover:bg-brand-50"
            >
              <span className="truncate font-medium">{g.name}</span>
              <ChevronLeft className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
            </Link>
            <button
              type="button"
              aria-label={`הסרת ${g.name} מהרשימה במכשיר הזה`}
              title="הסרה מהרשימה (הקבוצה עצמה לא נמחקת)"
              onClick={() => {
                forgetGroup(g.token)
                setGroups(loadSavedGroups())
              }}
              className="rounded-lg p-2 text-ink-muted hover:bg-canvas"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
