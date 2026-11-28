import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router'
import { AppShell } from './components/AppShell'
import { CollectionPage } from './pages/CollectionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ScanPage } from './pages/ScanPage'
import { ScanResultsPage } from './pages/ScanResultsPage'
import { SettingsPage } from './pages/SettingsPage'
import { WishlistPage } from './pages/WishlistPage'

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/collection" replace /> },
      { path: 'scan', element: <ScanPage /> },
      { path: 'scan/results', element: <ScanResultsPage /> },
      { path: 'collection', element: <CollectionPage /> },
      { path: 'wishlist', element: <WishlistPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

const router = createBrowserRouter(routes)

export default function App() {
  return <RouterProvider router={router} />
}
