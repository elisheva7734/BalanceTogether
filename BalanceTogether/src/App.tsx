import { createBrowserRouter, RouterProvider } from 'react-router'
import { MainLayout } from '@/layouts/MainLayout'
import { WelcomePage } from '@/pages/WelcomePage'
import { RouteErrorBoundary } from '@/components/RouteErrorBoundary'

const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [{ index: true, element: <WelcomePage /> }],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
