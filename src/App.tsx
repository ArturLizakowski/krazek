import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router'
import { AppShell } from './components/AppShell'
import { CollectionItemPage } from './pages/CollectionItemPage'
import { CollectionPage } from './pages/CollectionPage'
import { CoverPage } from './pages/CoverPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ReleasePage } from './pages/ReleasePage'
import { ScanPage } from './pages/ScanPage'
import { ScanResultsPage } from './pages/ScanResultsPage'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { WishlistPage } from './pages/WishlistPage'

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/collection" replace /> },
      { path: 'scan', element: <ScanPage /> },
      { path: 'scan/results', element: <ScanResultsPage /> },
      { path: 'scan/cover', element: <CoverPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'release/:id', element: <ReleasePage /> },
      { path: 'collection', element: <CollectionPage /> },
      { path: 'collection/:itemId', element: <CollectionItemPage /> },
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
