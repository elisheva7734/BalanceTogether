import { Outlet } from 'react-router'
import { Logo } from '@/components/Logo'

/** App shell: header, page content, footer. */
export function MainLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 print:hidden border-b border-line/70 bg-surface/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="print:hidden border-t border-line/70 py-6 text-center text-sm text-ink-muted">
        © {new Date().getFullYear()} ביחד באיזון
      </footer>
    </div>
  )
}
