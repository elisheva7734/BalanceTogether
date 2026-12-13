import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { LinkIcon, RefreshCw } from 'lucide-react'
import { Button, buttonClasses, Card, PageSpinner } from '@/components/ui'
import { BalanceChangeDialog } from '@/components/group/BalanceChangeDialog'
import { GroupContext, type GroupContextValue } from '@/components/group/GroupContext'
import { GroupDashboard } from '@/components/group/GroupDashboard'
import { ReportsView } from '@/components/reports/ReportsView'
import { IdentityPicker } from '@/components/group/IdentityPicker'
import { ShareLinkDialog } from '@/components/group/ShareLinkDialog'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGroupState } from '@/hooks/useGroupState'
import { errorCode, errorMessage } from '@/lib/errors'
import { getSavedGroup, saveGroup, TOKEN_PATTERN } from '@/lib/savedGroups'
import type { JoinResult } from '@/types/domain'

/** /g#<token> — the token sits after "#", so it is never sent to any server or log. */
export function GroupPage({ view = 'dashboard' }: { view?: 'dashboard' | 'reports' }) {
  const { hash, state } = useLocation()
  const token = hash.replace(/^#/, '')
  const justCreated = (state as { justCreated?: boolean } | null)?.justCreated === true

  if (!TOKEN_PATTERN.test(token)) return <InvalidLink />
  return <GroupLoader key={token} token={token} justCreated={justCreated} view={view} />
}

function GroupLoader({ token, justCreated, view }: { token: string; justCreated: boolean; view: 'dashboard' | 'reports' }) {
  const navigate = useNavigate()
  const { data, error, loading, refresh } = useGroupState(token)
  const [meId, setMeId] = useState<string | null>(() => getSavedGroup(token)?.participantId ?? null)
  const [shareOpen, setShareOpen] = useState(justCreated)
  const [joinResult, setJoinResult] = useState<JoinResult | null>(null)
  useDocumentTitle(data?.group.name)

  const groupName = data?.group.name
  useEffect(() => {
    if (groupName) saveGroup({ token, name: groupName })
  }, [token, groupName])

  const chooseIdentity = (id: string | null) => {
    setMeId(id)
    if (groupName) saveGroup({ token, name: groupName, participantId: id })
  }

  const me = data?.participants.find((p) => p.id === meId)

  const ctx = useMemo<GroupContextValue | null>(
    () => (data && me ? { token, state: data, me, refresh, switchIdentity: () => chooseIdentity(null) } : null),
    [data, me, token, refresh],
  )

  if (loading) return <PageSpinner label="טוען את הקבוצה…" />

  if (!data) {
    if (errorCode(error) === 'invalid_group_link') return <InvalidLink />
    return (
      <CenteredCard title="לא הצלחנו לטעון את הקבוצה" message={errorMessage(error)}>
        <Button onClick={() => void refresh()} icon={<RefreshCw className="size-4" />}>
          ניסיון נוסף
        </Button>
      </CenteredCard>
    )
  }

  if (!ctx) {
    return (
      <IdentityPicker
        token={token}
        state={data}
        onChoose={chooseIdentity}
        onJoined={async (result) => {
          await refresh()
          setJoinResult(data.expenses.length > 0 ? result : null)
          chooseIdentity(result.participant_id)
        }}
      />
    )
  }

  function closeShare() {
    setShareOpen(false)
    // Forget "just created" so a page reload does not reopen the dialog.
    if (justCreated) void navigate({ hash: `#${token}` }, { replace: true, state: null })
  }

  return (
    <GroupContext.Provider value={ctx}>
      {view === 'reports' ? <ReportsView /> : <GroupDashboard onShare={() => setShareOpen(true)} />}
      <ShareLinkDialog
        open={shareOpen}
        onClose={closeShare}
        token={token}
        groupName={data.group.name}
        justCreated={justCreated}
      />
      {joinResult && (
        <BalanceChangeDialog
          open
          onClose={() => setJoinResult(null)}
          state={data}
          joinedId={joinResult.participant_id}
          before={joinResult.balances_before}
          after={joinResult.balances_after}
        />
      )}
    </GroupContext.Provider>
  )
}

function InvalidLink() {
  return (
    <CenteredCard
      title="הקישור אינו תקין"
      message="ייתכן שהקישור הועתק באופן חלקי, או שהקבוצה לא קיימת. בקשו מחברי הקבוצה לשלוח את הקישור שוב."
    >
      <Link to="/" className={buttonClasses()}>
        לדף הבית
      </Link>
    </CenteredCard>
  )
}

function CenteredCard({ title, message, children }: { title: string; message: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <LinkIcon className="mx-auto mb-3 size-10 text-warning" aria-hidden="true" />
        <h1 className="mb-2 text-xl font-bold">{title}</h1>
        <p className="mb-6 text-ink-muted">{message}</p>
        {children}
      </Card>
    </div>
  )
}
