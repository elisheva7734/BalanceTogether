import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { TriangleAlert } from 'lucide-react'
import { buttonClasses, Card } from '@/components/ui'

/** Shown by the router when a page throws or a route is not found. */
export function RouteErrorBoundary() {
  const error = useRouteError()

  let title = 'משהו השתבש'
  let message = 'אירעה שגיאה בלתי צפויה. נסו לרענן את הדף.'

  if (isRouteErrorResponse(error) && error.status === 404) {
    title = 'הדף לא נמצא'
    message = 'ייתכן שהקישור שגוי או שהדף הוסר.'
  } else if (import.meta.env.DEV && error instanceof Error) {
    message = error.message
  }

  if (import.meta.env.DEV) console.error(error)

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <TriangleAlert className="mx-auto mb-3 size-10 text-warning" aria-hidden="true" />
        <h1 className="mb-2 text-xl font-bold">{title}</h1>
        <p className="mb-6 text-ink-muted">{message}</p>
        <Link to="/" className={buttonClasses('primary', 'md')}>
          חזרה לדף הבית
        </Link>
      </Card>
    </main>
  )
}
