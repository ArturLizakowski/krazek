import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { createApiClient, type ApiClient } from '../api'
import { useSettings } from './settings'

const ApiContext = createContext<ApiClient | null>(null)

export function ApiProvider({ children, client }: { children: ReactNode; client?: ApiClient }) {
  const { settings } = useSettings()
  const { discogsToken, anthropicKey } = settings
  const value = useMemo(
    () => client ?? createApiClient({ discogsToken, anthropicKey }),
    [client, discogsToken, anthropicKey],
  )
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>
}

export function useApi(): ApiClient {
  const ctx = useContext(ApiContext)
  if (!ctx) throw new Error('useApi must be used inside ApiProvider')
  return ctx
}
