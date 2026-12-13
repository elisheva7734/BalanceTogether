import { ApiError } from '@/services/api'
import { SupabaseConfigError } from '@/services/supabase'

const MESSAGES: Record<string, string> = {
  invalid_group_link: 'הקישור לקבוצה אינו תקין, או שהקבוצה לא קיימת.',
  invalid_group_name: 'יש להזין שם קבוצה (עד 80 תווים).',
  invalid_display_name: 'יש להזין שם (עד 40 תווים).',
  display_name_taken: 'כבר יש בקבוצה משתתף פעיל בשם הזה. יש לבחור שם אחר.',
  too_many_participants: 'הקבוצה הגיעה למספר המשתתפים המרבי (50).',
  participant_not_found: 'המשתתף לא נמצא בקבוצה. ייתכן שהנתונים התעדכנו – נסו לרענן.',
  participant_inactive: 'המשתתף הוסר מהקבוצה ולא ניתן לבצע עבורו פעולה זו.',
  last_active_participant: 'אי אפשר להסיר את המשתתף הפעיל האחרון בקבוצה.',
  invalid_category_name: 'יש להזין שם קטגוריה (עד 30 תווים).',
  category_exists: 'קטגוריה בשם הזה כבר קיימת.',
  too_many_categories: 'הקבוצה הגיעה למספר הקטגוריות המרבי.',
  category_not_found: 'הקטגוריה לא נמצאה.',
  invalid_description: 'יש להזין תיאור (עד 120 תווים).',
  invalid_amount: 'יש להזין סכום חיובי ותקין.',
  invalid_date: 'התאריך אינו תקין.',
  invalid_notes: 'ההערה ארוכה מדי.',
  missing_request_id: 'שגיאה פנימית בשליחת הבקשה. נסו שוב.',
  expense_not_found: 'ההוצאה לא נמצאה. ייתכן שנמחקה בינתיים.',
  expense_changed_by_someone_else: 'מישהו אחר עדכן את ההוצאה בינתיים. הנתונים רועננו – בדקו ונסו שוב.',
  transfer_not_found: 'ההעברה לא נמצאה.',
  only_recipient_can_resolve: 'רק מקבל ההעברה יכול לאשר או לדחות אותה.',
  only_sender_can_cancel: 'רק מי שדיווח על ההעברה יכול לבטל אותה.',
  transfer_already_confirmed: 'ההעברה כבר אושרה.',
  transfer_not_pending: 'ההעברה כבר אינה ממתינה לאישור.',
  invalid_transfer_parties: 'אי אפשר להעביר כסף לעצמך.',
  network: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.',
}

const FALLBACK = 'אירעה שגיאה בלתי צפויה. נסו שוב.'

export function errorCode(err: unknown): string | null {
  return err instanceof ApiError ? err.code : null
}

/** Turns any error into a short Hebrew message suitable for the user. */
export function errorMessage(err: unknown): string {
  if (err instanceof SupabaseConfigError) return 'המערכת עדיין לא מחוברת למסד הנתונים.'
  if (err instanceof ApiError) return MESSAGES[err.code] ?? FALLBACK
  if (import.meta.env.DEV) console.error(err)
  return FALLBACK
}
