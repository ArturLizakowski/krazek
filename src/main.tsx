import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ErrorState, Spinner } from './components/StateViews'
import { UpdatePrompt } from './components/UpdatePrompt'
import { detectLanguage } from './i18n/translate'
import './index.css'
import { ApiProvider } from './state/api'
import { EnrichmentProvider } from './state/enrichment'
import { I18nProvider, SettingsI18nProvider, useT } from './state/i18n'
import { SettingsProvider, useSettings } from './state/settings'
import { useApplyTheme } from './state/theme'
import { ToastProvider } from './state/toast'

function ThemeController({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  useApplyTheme(settings.theme)
  return <>{children}</>
}

function Splash() {
  return (
    <div className="flex h-full items-center justify-center">
      <Spinner size={56} />
    </div>
  )
}

function DatabaseError() {
  const { t } = useT()
  return (
    <div className="flex h-full items-center justify-center">
      <ErrorState message={t('error.db')} onRetry={() => window.location.reload()} />
    </div>
  )
}

function CrashScreen() {
  const { t } = useT()
  return (
    <div className="flex h-full items-center justify-center">
      <ErrorState title={t('state.error.title')} onRetry={() => window.location.reload()} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider language={detectLanguage()}>
      <ErrorBoundary fallback={() => <CrashScreen />}>
        <SettingsProvider fallback={<Splash />} renderError={() => <DatabaseError />}>
          <SettingsI18nProvider>
            <ThemeController>
              <ApiProvider>
                <EnrichmentProvider>
                  <ToastProvider>
                    <App />
                    <UpdatePrompt />
                  </ToastProvider>
                </EnrichmentProvider>
              </ApiProvider>
            </ThemeController>
          </SettingsI18nProvider>
        </SettingsProvider>
      </ErrorBoundary>
    </I18nProvider>
  </StrictMode>,
)
