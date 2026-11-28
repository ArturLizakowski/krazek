import { Suspense, useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { useT } from '../state/i18n'
import { useOnline } from '../state/online'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorState, LoadingState } from './StateViews'
import { WifiOffIcon } from './icons'
import { TabBar } from './TabBar'

function RouteError() {
  const { t } = useT()
  const online = useOnline()
  return (
    <ErrorState
      message={online ? t('state.error.generic') : t('state.offline.body')}
      onRetry={() => window.location.reload()}
    />
  )
}

const renderRouteError = () => <RouteError />

export function AppShell() {
  const { t } = useT()
  const online = useOnline()
  const location = useLocation()
  const navigationType = useNavigationType()
  const mainRef = useRef<HTMLElement>(null)

  // The page itself never scrolls (no rubber-banding); <main> is the scroll container.
  // New screens start at the top; back/forward keeps the browser's position.
  // Focus moves to the new screen so screen readers announce it (not on the first render).
  const firstRender = useRef(true)
  useEffect(() => {
    if (navigationType !== 'POP') mainRef.current?.scrollTo({ top: 0 })
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, navigationType])

  return (
    <div className="flex h-full flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2"
      >
        {t('a11y.skipToContent')}
      </a>
      {!online && (
        <div
          className="flex shrink-0 items-center justify-center gap-2 bg-text px-4 py-2 text-center text-sm text-bg"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
          role="status"
          data-testid="offline-banner"
        >
          <WifiOffIcon size={18} />
          <span>{t('state.offlineBanner')}</span>
        </div>
      )}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="relative flex-1 overflow-y-auto overscroll-contain focus:outline-none"
        style={{ paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
      >
        <ErrorBoundary key={location.pathname} fallback={renderRouteError}>
          <Suspense fallback={<LoadingState />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <TabBar />
    </div>
  )
}
