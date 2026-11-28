import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadSettings, saveSetting, type AppSettings } from '../db/settings'

interface SettingsContextValue {
  settings: AppSettings
  update: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

type LoadState = { status: 'loading' } | { status: 'ready'; settings: AppSettings } | { status: 'error'; error: unknown }

export function SettingsProvider({
  children,
  fallback,
  renderError,
}: {
  children: ReactNode
  fallback: ReactNode
  renderError: (error: unknown) => ReactNode
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    loadSettings()
      .then((settings) => !cancelled && setState({ status: 'ready', settings }))
      .catch((error: unknown) => !cancelled && setState({ status: 'error', error }))
    return () => {
      cancelled = true
    }
  }, [])

  const update = useCallback(async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setState((prev) => (prev.status === 'ready' ? { status: 'ready', settings: { ...prev.settings, [key]: value } } : prev))
    await saveSetting(key, value)
  }, [])

  const value = useMemo(
    () => (state.status === 'ready' ? { settings: state.settings, update } : null),
    [state, update],
  )

  if (state.status === 'loading') return <>{fallback}</>
  if (state.status === 'error') return <>{renderError(state.error)}</>
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider')
  return ctx
}
