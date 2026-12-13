import { ArrowLeftRight, Receipt, Scale, Users } from 'lucide-react'
import { CreateGroupCard } from '@/components/CreateGroupCard'
import { DevConfigNotice } from '@/components/DevConfigNotice'
import { FeatureCard } from '@/components/FeatureCard'
import { MyGroupsCard } from '@/components/MyGroupsCard'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const features = [
  {
    icon: <Users className="size-5" />,
    title: 'קבוצות משותפות',
    description: 'יוצרים קבוצה, משתפים קישור – וכל המשתתפים רואים את אותה תמונה.',
  },
  {
    icon: <Receipt className="size-5" />,
    title: 'יתרות ברורות',
    description: 'כל הוצאה מתחלקת בדיוק עד האגורה, וכל אחד יודע כמה שילם ומה חלקו.',
  },
  {
    icon: <ArrowLeftRight className="size-5" />,
    title: 'התחשבנות פשוטה',
    description: 'מינימום העברות, דיווח על תשלום ואישור קבלה – בלי ויכוחים.',
  },
]

export function WelcomePage() {
  useDocumentTitle()

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[32rem] bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_65%)]"
      />

      <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 text-center sm:px-6 sm:pt-20">
        <span className="mx-auto mb-6 inline-flex size-16 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-700/25">
          <Scale className="size-8" aria-hidden="true" />
        </span>
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">ביחד באיזון</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-muted sm:text-xl">
          הוצאות משותפות. יתרות ברורות. התחשבנות פשוטה.
        </p>
        <div className="mt-6">
          <DevConfigNotice />
        </div>
      </section>

      <section className="mx-auto grid max-w-4xl gap-6 px-4 pb-12 sm:px-6 md:grid-cols-2 md:items-start">
        <CreateGroupCard />
        <MyGroupsCard />
      </section>

      <section aria-label="מה במערכת" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
          {features.map((f) => (
            <FeatureCard key={f.title} {...f} />
          ))}
        </div>
      </section>
    </div>
  )
}
