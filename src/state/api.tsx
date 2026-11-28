import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { createApiClient, resolveApiBaseUrl, type ApiClient } from '../api'
import { useSettings } from './settings'

const ApiContext = createContext<ApiClient | null>(null)

export function ApiProvider({ children, client }: { children: ReactNode; client?: ApiClient }) {
  const { settings } = useSettings()
  const baseUrl = resolveApiBaseUrl(settings.apiUrl)
  const value = useMemo(() => client ?? createApiClient(baseUrl, settings.deviceId), [client, baseUrl, settings.deviceId])
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>
}

export function useApi(): ApiClient {
  const ctx = useContext(ApiContext)
  if (!ctx) throw new Error('useApi must be used inside ApiProvider')
  return ctx
}
