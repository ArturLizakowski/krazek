import type { ApiClient } from './client'
import { HttpApiClient, normalizeBaseUrl } from './http'
import { LazyMockApiClient } from './lazyMock'

export * from './client'

/** Discogs' own API is never our server (it needs the secret token, which lives in the Worker). */
function isDiscogsAddress(value: string): boolean {
  return /(^|[/.])discogs\.com(?=[/:]|$)/i.test(value.replace(/^https?:\/\//i, '/'))
}

/**
 * API base URL: user override from settings, else the build-time VITE_API_URL, else none (mock mode).
 * A Discogs address saved by mistake is ignored instead of breaking every request.
 */
export function resolveApiBaseUrl(override: string, envUrl: string | undefined = import.meta.env.VITE_API_URL): string {
  const own = override.trim()
  const value = (own && !isDiscogsAddress(own) ? own : '') || envUrl?.trim() || ''
  return value ? normalizeBaseUrl(value) : ''
}

export function createApiClient(baseUrl: string, deviceId: string): ApiClient {
  if (!baseUrl) {
    const latency = Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 450)
    return new LazyMockApiClient(Number.isFinite(latency) ? latency : 450)
  }
  return new HttpApiClient({ baseUrl, deviceId })
}
