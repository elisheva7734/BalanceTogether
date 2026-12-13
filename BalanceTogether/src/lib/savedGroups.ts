/**
 * Groups this device has opened, kept in localStorage: the link token (the access key),
 * the group name, and which participant the user said they are.
 * Choosing a participant is a convenience only — it is NOT identity verification.
 */
export interface SavedGroup {
  token: string
  name: string
  participantId: string | null
  lastVisitedAt: string
}

const KEY = 'tib:groups'

export function loadSavedGroups(): SavedGroup[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (g): g is SavedGroup =>
        typeof g === 'object' && g !== null && typeof g.token === 'string' && typeof g.name === 'string',
    )
  } catch {
    return []
  }
}

function store(groups: SavedGroup[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(groups))
  } catch {
    // Storage full or disabled (private mode) — the app still works, it just won't remember.
  }
}

export function getSavedGroup(token: string): SavedGroup | undefined {
  return loadSavedGroups().find((g) => g.token === token)
}

/** Creates or updates a saved group. `participantId` is kept unless explicitly given. */
export function saveGroup(patch: { token: string; name: string; participantId?: string | null }): void {
  const groups = loadSavedGroups()
  const existing = groups.find((g) => g.token === patch.token)
  const updated: SavedGroup = {
    token: patch.token,
    name: patch.name,
    participantId: patch.participantId !== undefined ? patch.participantId : (existing?.participantId ?? null),
    lastVisitedAt: new Date().toISOString(),
  }
  store([updated, ...groups.filter((g) => g.token !== patch.token)])
}

export function forgetGroup(token: string): void {
  store(loadSavedGroups().filter((g) => g.token !== token))
}

export function groupPath(token: string): string {
  return `/g#${token}`
}

export function groupLink(token: string): string {
  return `${window.location.origin}${groupPath(token)}`
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
