/**
 * Reads and validates the public environment variables.
 * Only VITE_-prefixed variables reach the browser — never put secrets here.
 */
export interface SupabaseEnv {
  url: string
  anonKey: string
}

export type EnvResult = { ok: true; value: SupabaseEnv } | { ok: false; missing: string[] }

export function readSupabaseEnv(): EnvResult {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

  const missing: string[] = []
  if (!url) missing.push('VITE_SUPABASE_URL')
  if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY')
  if (missing.length > 0) return { ok: false, missing }

  if (!URL.canParse(url)) {
    return { ok: false, missing: ['VITE_SUPABASE_URL (כתובת לא תקינה)'] }
  }

  return { ok: true, value: { url, anonKey } }
}
