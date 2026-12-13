import { createBrowserRouter, RouterProvider } from 'react-router'
import { ToastProvider } from '@/components/ui'
import { RouteErrorBoundary } from '@/components/RouteErrorBoundary'
import { MainLayout } from '@/layouts/MainLayout'
import { GroupPage } from '@/pages/GroupPage'
import { WelcomePage } from '@/pages/WelcomePage'

const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <WelcomePage /> },
      { path: 'g', element: <GroupPage /> },
      { path: 'g/reports', element: <GroupPage view="reports" /> },
    ],
  },
])

export function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  )
}
