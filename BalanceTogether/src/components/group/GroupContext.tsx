import { createContext, useContext } from 'react'
import type { GroupState, Participant } from '@/types/domain'

export interface GroupContextValue {
  token: string
  state: GroupState
  /** The participant this device chose to act as (not a verified identity). */
  me: Participant
  refresh: () => Promise<void>
  switchIdentity: () => void
}

export const GroupContext = createContext<GroupContextValue | null>(null)

export function useGroup(): GroupContextValue {
  const ctx = useContext(GroupContext)
  if (!ctx) throw new Error('useGroup must be used inside <GroupContext.Provider>')
  return ctx
}
