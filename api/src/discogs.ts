import { HttpError } from './http'

const DISCOGS_API = 'https://api.discogs.com'

/** Raw Discogs shapes (only the fields we use). */
export interface DiscogsSearchResult {
  id: number
  type: string
  title: string
  year?: string | number
  country?: string
  format?: string[]
  label?: string[]
  catno?: string
  barcode?: string[]
  genre?: string[]
  thumb?: string
  cover_image?: string
}

export interface DiscogsSearchResponse {
  pagination: { page: number; pages: number; per_page: number; items: number }
  results: DiscogsSearchResult[]
}

export interface DiscogsArtist {
  name: string
  anv?: string
  join?: string
}

export interface DiscogsRelease {
  id: number
  title: string
  artists?: DiscogsArtist[]
  labels?: { name: string; catno?: string }[]
  formats?: { name: string; qty?: string; descriptions?: string[]; text?: string }[]
  year?: number
  released?: string
  country?: string
  genres?: string[]
  styles?: string[]
  tracklist?: { position?: string; type_?: string; title: string; duration?: string }[]
  identifiers?: { type: string; value: string; description?: string }[]
  images?: { type: string; uri: string; uri150?: string }[]
  lowest_price?: number | null
  num_for_sale?: number
  uri?: string
}

export interface DiscogsSearchQuery {
  q?: string
  artist?: string
  release_title?: string
  catno?: string
  barcode?: string
  format?: string
  page?: number
  per_page?: number
}

export interface DiscogsClientOptions {
  token: string
  userAgent: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export class DiscogsClient {
  private readonly token: string
  private readonly userAgent: string
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  constructor(options: DiscogsClientOptions) {
    this.token = options.token
    this.userAgent = options.userAgent
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args))
    this.timeoutMs = options.timeoutMs ?? 10_000
  }

  search(query: DiscogsSearchQuery): Promise<DiscogsSearchResponse> {
    return this.get<DiscogsSearchResponse>('/database/search', { type: 'release', ...query })
  }

  release(id: number, currency?: string): Promise<DiscogsRelease> {
    return this.get<DiscogsRelease>(`/releases/${id}`, currency ? { curr_abbr: currency } : {})
  }

  private async get<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    const url = new URL(`${DISCOGS_API}${path}`)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
    }

    let response: Response
    try {
      response = await this.fetchImpl(url.toString(), {
        headers: {
          Authorization: `Discogs token=${this.token}`,
          'User-Agent': this.userAgent,
          Accept: 'application/vnd.discogs.v2.discogs+json',
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (error) {
      if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new HttpError(504, 'upstream_timeout', 'Discogs did not respond in time')
      }
      throw new HttpError(502, 'upstream_error', 'Could not reach Discogs')
    }

    if (response.status === 404) throw new HttpError(404, 'not_found', 'Release not found on Discogs')
    if (response.status === 429) {
      throw new HttpError(429, 'rate_limited', 'Discogs rate limit reached', 60)
    }
    if (!response.ok) {
      console.error(`Discogs ${path} failed with HTTP ${response.status}`)
      throw new HttpError(502, 'upstream_error', `Discogs returned HTTP ${response.status}`)
    }
    return (await response.json()) as T
  }
}
