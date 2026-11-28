import type { ApiClient } from './client'
import { HttpApiClient, normalizeBaseUrl } from './http'
import { MockApiClient } from './mock/mockClient'

export * from './client'

/** API base URL: user override from settings, else the build-time VITE_API_URL, else none (mock mode). */
export function resolveApiBaseUrl(override: string, envUrl: string | undefined = import.meta.env.VITE_API_URL): string {
  const value = override.trim() || envUrl?.trim() || ''
  return value ? normalizeBaseUrl(value) : ''
}

export function createApiClient(baseUrl: string, deviceId: string): ApiClient {
  if (!baseUrl) {
    const latency = Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 450)
    return new MockApiClient({ latencyMs: Number.isFinite(latency) ? latency : 450 })
  }
  return new HttpApiClient({ baseUrl, deviceId })
}
