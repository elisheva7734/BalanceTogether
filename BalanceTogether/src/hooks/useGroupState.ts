import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/services/api'
import type { GroupState } from '@/types/domain'

const POLL_MS = 15_000

interface Result {
  data: GroupState | null
  error: unknown
  loading: boolean
  refresh: () => Promise<void>
}

/**
 * Loads a group's full state and keeps it fresh: refreshes every 15 seconds while the
 * tab is visible, and whenever the window regains focus. Out-of-order responses are ignored.
 */
export function useGroupState(token: string): Result {
  const [data, setData] = useState<GroupState | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const next = await api.getGroupState(token)
      if (id !== latest.current) return
      setData(next)
      setError(null)
    } catch (err) {
      if (id !== latest.current) return
      setError(err)
    } finally {
      if (id === latest.current) setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, POLL_MS)
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  return { data, error, loading, refresh }
}
