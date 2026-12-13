import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/services/api'
import type { NotificationsResult } from '@/types/domain'

const POLL_MS = 15_000
const EMPTY: NotificationsResult = { unread_count: 0, items: [] }

/** The current participant's notifications, refreshed every 15 s while visible and on focus. */
export function useNotifications(token: string, participantId: string) {
  const [data, setData] = useState<NotificationsResult>(EMPTY)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const next = await api.getNotifications(token, participantId)
      if (id === latest.current) setData(next)
    } catch {
      // Notifications are secondary: keep the last known list; the main view reports connection errors.
    }
  }, [token, participantId])

  useEffect(() => {
    setData(EMPTY)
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

  const markRead = useCallback(
    async (ids?: string[]) => {
      // Update the screen right away, then confirm with the server.
      setData((d) => {
        const now = new Date().toISOString()
        const items = d.items.map((n) => (!n.read_at && (!ids || ids.includes(n.id)) ? { ...n, read_at: now } : n))
        return { items, unread_count: ids ? Math.max(0, d.unread_count - ids.length) : 0 }
      })
      try {
        await api.markNotificationsRead(token, participantId, ids)
      } finally {
        await refresh()
      }
    },
    [token, participantId, refresh],
  )

  return { ...data, refresh, markRead }
}
