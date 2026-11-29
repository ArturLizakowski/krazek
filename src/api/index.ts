import { cleanDiscogsToken } from '../../shared/discogsToken'
import type { ApiClient } from './client'
import { DirectApiClient } from './direct'
import { LazyMockApiClient } from './lazyMock'

export * from './client'

export interface ApiCredentials {
  /** Discogs personal access token (as entered; cleaned here). */
  discogsToken: string
  /** Optional Anthropic API key for cover recognition. */
  anthropicKey: string
}

/** Live Discogs client when a token is set, otherwise demo mode with sample data. */
export function createApiClient({ discogsToken, anthropicKey }: ApiCredentials): ApiClient {
  const token = cleanDiscogsToken(discogsToken)
  if (token) return new DirectApiClient({ discogsToken: token, anthropicKey: anthropicKey.trim() })
  const latency = Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 450)
  return new LazyMockApiClient(Number.isFinite(latency) ? latency : 450)
}
