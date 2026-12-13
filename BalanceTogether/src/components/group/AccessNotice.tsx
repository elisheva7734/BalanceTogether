import { Notice } from '@/components/ui'

/** Explains the access model: the link is the key; choosing a name is not identity verification. */
export function AccessNotice({ className }: { className?: string }) {
  return (
    <Notice kind="warning" className={className}>
      <strong className="font-semibold">הקישור הוא המפתח לקבוצה.</strong> כל מי שמחזיק בו יכול לצפות ולבצע פעולות.
      בחירת שם נשמרת רק במכשיר הזה ואינה מהווה אימות זהות – כל אחד יכול לפעול בשם כל משתתף. שתפו את הקישור רק עם חברי
      הקבוצה.
    </Notice>
  )
}
