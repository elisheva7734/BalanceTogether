import { Button, Dialog, Money } from '@/components/ui'
import { participantName } from '@/lib/groupSelectors'
import type { BalanceSnapshot, GroupState } from '@/types/domain'

interface Props {
  open: boolean
  onClose: () => void
  state: GroupState
  joinedId: string
  before: BalanceSnapshot
  after: BalanceSnapshot
}

/** After joining: shows how every balance changed because past expenses are now split by one more person. */
export function BalanceChangeDialog({ open, onClose, state, joinedId, before, after }: Props) {
  const rows = Object.keys(after).filter((id) => (before[id] ?? null) !== after[id])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="הצטרפת לקבוצה"
      footer={<Button onClick={onClose}>הבנתי</Button>}
    >
      <p className="mb-4 text-ink-muted">
        מעכשיו {participantName(state, joinedId)} משתתף/ת בחלוקה של כל ההוצאות – גם אלה שנרשמו לפני ההצטרפות.
        העברות שכבר אושרו לא השתנו. כך השתנו היתרות:
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-ink-muted">
              <th className="py-2 text-start font-medium">משתתף</th>
              <th className="py-2 text-start font-medium">לפני</th>
              <th className="py-2 text-start font-medium">אחרי</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((id) => (
              <tr key={id} className="border-b border-line/60 last:border-0">
                <td className="py-2">{participantName(state, id)}</td>
                <td className="py-2">{id in before ? <Money agorot={before[id]!} /> : '—'}</td>
                <td className="py-2 font-semibold">
                  <Money agorot={after[id]!} className={after[id]! < 0 ? 'text-negative' : after[id]! > 0 ? 'text-positive' : ''} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-muted">סכום חיובי = מגיע לו כסף; סכום שלילי = חייב כסף.</p>
    </Dialog>
  )
}
