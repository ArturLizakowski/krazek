import { ApiError } from '../api/client'
import { fetchWithTimeout } from './http'
import type { DiscogsRelease, DiscogsSearchQuery, DiscogsSearchResponse } from './types'

export const DISCOGS_API = 'https://api.discogs.com'

export interface DiscogsClientOptions {
  /** Personal access token from https://www.discogs.com/settings/developers */
  token: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

/**
 * Talks to the Discogs API straight from the browser.
 *
 * The token goes in the `token` query parameter (supported by Discogs) instead of an
 * Authorization header: with no custom headers the request stays a "simple" CORS request,
 * so the browser does not send a preflight. The browser's own User-Agent is used
 * (pages cannot override it).
 */
export class DiscogsClient {
  private readonly token: string
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  constructor(options: DiscogsClientOptions) {
    this.token = options.token
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args))
    this.timeoutMs = options.timeoutMs ?? 15_000
  }

  search(query: DiscogsSearchQuery, signal?: AbortSignal): Promise<DiscogsSearchResponse> {
    return this.get<DiscogsSearchResponse>('/database/search', { type: 'release', ...query }, signal)
  }

  release(id: number, currency?: string, signal?: AbortSignal): Promise<DiscogsRelease> {
    return this.get<DiscogsRelease>(`/releases/${id}`, currency ? { curr_abbr: currency } : {}, signal)
  }

  /** Who the token belongs to (used by "Test connection"). */
  identity(signal?: AbortSignal): Promise<{ id: number; username: string }> {
    return this.get('/oauth/identity', {}, signal)
  }

  private async get<T>(path: string, params: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
    const url = new URL(`${DISCOGS_API}${path}`)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
    }
    url.searchParams.set('token', this.token)

    const response = await fetchWithTimeout(this.fetchImpl, url.toString(), { method: 'GET' }, this.timeoutMs, signal)

    if (response.status === 401) throw new ApiError('unauthorized', 'Discogs rejected the token', { status: 401 })
    if (response.status === 403) throw new ApiError('forbidden', 'Discogs refused the request', { status: 403 })
    if (response.status === 404) throw new ApiError('not_found', 'Not found on Discogs', { status: 404 })
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('Retry-After')) || 60
      throw new ApiError('rate_limited', 'Discogs rate limit reached', { status: 429, retryAfter })
    }
    if (!response.ok) {
      throw new ApiError('upstream_error', `Discogs returned HTTP ${response.status}`, { status: response.status })
    }
    try {
      return (await response.json()) as T
    } catch {
      throw new ApiError('invalid_response', 'Discogs sent an unreadable response')
    }
  }
}
