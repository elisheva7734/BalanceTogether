import { Info } from 'lucide-react'
import { isSupabaseConfigured } from '@/services/supabase'

/** Development-only hint shown while Supabase environment variables are missing. */
export function DevConfigNotice() {
  if (!import.meta.env.DEV || isSupabaseConfigured()) return null

  return (
    <div
      role="status"
      className="mx-auto flex max-w-xl items-start gap-2 rounded-xl border border-warning/30 bg-amber-50 p-3 text-start text-sm text-amber-900"
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        מצב פיתוח: Supabase עדיין לא מוגדר. העתיקו את <code dir="ltr">.env.example</code> לקובץ{' '}
        <code dir="ltr">.env</code> ומלאו את הערכים.
      </span>
    </div>
  )
}
