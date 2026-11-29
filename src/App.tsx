import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router'
import { AppShell } from './components/AppShell'
import { LoadingState } from './components/StateViews'
import { NotFoundPage } from './pages/NotFoundPage'
import { useSettings } from './state/settings'

/** Route-level code splitting: each screen is its own chunk. */
function page<K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) {
  const Component = lazy<ComponentType>(async () => ({ default: (await loader())[name] as ComponentType }))
  return <Component />
}

/** "/" is the PWA start_url: first run → onboarding, afterwards → collection. */
function RootRedirect() {
  const { settings } = useSettings()
  return <Navigate to={settings.onboardingDone ? '/collection' : '/welcome'} replace />
}

export const routes: RouteObject[] = [
  {
    path: 'welcome',
    element: <Suspense fallback={<LoadingState />}>{page(() => import('./pages/WelcomePage'), 'WelcomePage')}</Suspense>,
  },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <RootRedirect /> },
      { path: 'scan', element: page(() => import('./pages/ScanPage'), 'ScanPage') },
      { path: 'scan/results', element: page(() => import('./pages/ScanResultsPage'), 'ScanResultsPage') },
      { path: 'scan/cover', element: page(() => import('./pages/CoverPage'), 'CoverPage') },
      { path: 'search', element: page(() => import('./pages/SearchPage'), 'SearchPage') },
      { path: 'release/:id', element: page(() => import('./pages/ReleasePage'), 'ReleasePage') },
      { path: 'collection', element: page(() => import('./pages/CollectionPage'), 'CollectionPage') },
      { path: 'collection/:itemId', element: page(() => import('./pages/CollectionItemPage'), 'CollectionItemPage') },
      { path: 'wishlist', element: page(() => import('./pages/WishlistPage'), 'WishlistPage') },
      { path: 'settings', element: page(() => import('./pages/SettingsPage'), 'SettingsPage') },
      { path: 'settings/privacy', element: page(() => import('./pages/PrivacyPage'), 'PrivacyPage') },
      { path: 'install', element: page(() => import('./pages/InstallPage'), 'InstallPage') },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

// On GitHub Pages the app lives under /krazek/ (Vite `base`), elsewhere at the root.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined
const router = createBrowserRouter(routes, { basename })

export default function App() {
  return <RouterProvider router={router} />
}
