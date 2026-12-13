import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readSupabaseEnv } from '@/lib/env'

/**
 * Single shared Supabase client, created lazily on first use, so the app still
 * renders (with a clear message) when configuration is missing.
 * Uses only the public anon key — the service role key must never be used in the frontend.
 */
let client: SupabaseClient | null = null

export class SupabaseConfigError extends Error {
  readonly missing: string[]

  constructor(missing: string[]) {
    super(`Supabase אינו מוגדר. חסרים משתני סביבה: ${missing.join(', ')}`)
    this.name = 'SupabaseConfigError'
    this.missing = missing
  }
}

export function isSupabaseConfigured(): boolean {
  return readSupabaseEnv().ok
}

export function getSupabase(): SupabaseClient {
  if (client) return client

  const env = readSupabaseEnv()
  if (!env.ok) throw new SupabaseConfigError(env.missing)

  client = createClient(env.value.url, env.value.anonKey, {
    // No user accounts in this app — access is via group links.
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}
