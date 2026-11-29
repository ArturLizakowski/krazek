import {
  DISCOGS_CURRENCIES,
  MAX_IDENTIFY_CANDIDATES,
  MAX_IMAGE_BYTES,
  type CoverFormat,
  type IdentifyResponse,
  type MediaFormat,
  type ReleaseDetails,
  type ReleaseSummary,
  type SearchParams,
  type SearchResponse,
} from '../../shared/apiTypes'
import { barcodeVariants, digitsOnly, sameBarcode, spacedBarcode } from '../../shared/barcode'
import { ApiError } from '../api/client'
import { identifyCover } from './claude'
import { DiscogsClient } from './client'
import { detailsFromRelease, summaryFromSearch } from './normalize'
import type { DiscogsSearchQuery } from './types'

const SEARCH_PAGE_SIZE = 20
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const DISCOGS_FORMAT: Record<Exclude<MediaFormat, 'other'>, string> = {
  vinyl: 'Vinyl',
  cd: 'CD',
  cassette: 'Cassette',
}

/** Small in-memory cache with TTL (per page load) so repeated lookups do not hit the rate limit. */
class MemoryCache {
  private readonly entries = new Map<string, { expires: number; value: unknown }>()
  private readonly maxEntries: number

  constructor(maxEntries = 300) {
    this.maxEntries = maxEntries
  }

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expires <= Date.now()) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value as T
  }

  put(key: string, value: unknown) {
    this.entries.delete(key)
    this.entries.set(key, { value, expires: Date.now() + CACHE_TTL_MS })
    while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!)
  }
}

/** Validates and normalises search parameters (same rules the former server applied). */
export function validateSearchParams(input: SearchParams): SearchParams {
  const clean = (value: string | undefined, max = 200) => {
    const v = value?.trim()
    if (!v) return undefined
    if (v.length > max) throw new ApiError('bad_request', 'Search text is too long')
    return v
  }
  const params: SearchParams = {
    q: clean(input.q),
    artist: clean(input.artist),
    title: clean(input.title),
    catno: clean(input.catno, 60),
    barcode: clean(input.barcode, 40),
    format: input.format,
    page: input.page,
  }
  if (params.barcode) {
    const digits = digitsOnly(params.barcode)
    if (digits.length < 8 || digits.length > 14) throw new ApiError('bad_request', 'A barcode has 8–14 digits')
    params.barcode = digits
  }
  if (params.page !== undefined && (!Number.isInteger(params.page) || params.page < 1 || params.page > 100)) {
    throw new ApiError('bad_request', 'Page must be 1–100')
  }
  if (!params.q && !params.artist && !params.title && !params.catno && !params.barcode) {
    throw new ApiError('bad_request', 'Provide at least one search field')
  }
  return params
}

/** Base64 without blowing the call stack on large images. */
export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export interface DiscogsServiceOptions {
  discogsToken: string
  /** Optional: enables cover recognition. */
  anthropicKey?: string
  fetchImpl?: typeof fetch
}

/** Everything the app needs from Discogs (and Claude for covers), running in the browser. */
export class DiscogsService {
  private readonly client: DiscogsClient
  private readonly cache = new MemoryCache()
  private readonly anthropicKey: string
  private readonly fetchImpl?: typeof fetch

  constructor(options: DiscogsServiceOptions) {
    this.client = new DiscogsClient({ token: options.discogsToken, fetchImpl: options.fetchImpl })
    this.anthropicKey = options.anthropicKey?.trim() ?? ''
    this.fetchImpl = options.fetchImpl
  }

  get canIdentify(): boolean {
    return this.anthropicKey !== ''
  }

  identity(signal?: AbortSignal) {
    return this.client.identity(signal)
  }

  private async cachedSearch(query: DiscogsSearchQuery, signal?: AbortSignal): Promise<SearchResponse> {
    const key = `search:${JSON.stringify(query)}`
    const cached = this.cache.get<SearchResponse>(key)
    if (cached) return cached
    const raw = await this.client.search({ per_page: SEARCH_PAGE_SIZE, ...query }, signal)
    const response: SearchResponse = {
      results: raw.results.filter((r) => r.type === 'release').map(summaryFromSearch),
      page: raw.pagination.page,
      pages: raw.pagination.pages,
      total: raw.pagination.items,
    }
    this.cache.put(key, response)
    return response
  }

  async search(input: SearchParams, signal?: AbortSignal): Promise<SearchResponse> {
    const params = validateSearchParams(input)
    const base: DiscogsSearchQuery = {
      q: params.q,
      artist: params.artist,
      release_title: params.title,
      catno: params.catno,
      format: params.format && params.format !== 'other' ? DISCOGS_FORMAT[params.format] : undefined,
      page: params.page,
    }
    if (!params.barcode) return this.cachedSearch(base, signal)

    // Discogs stores barcodes inconsistently (UPC-A with or without the leading 0, digits with or
    // without the printed spaces): try each spelling, cheapest first, and stop at the first hit.
    const spellings = new Set(barcodeVariants(params.barcode))
    const spaced = spacedBarcode(params.barcode)
    if (spaced) spellings.add(spaced)
    for (const barcode of spellings) {
      const result = await this.cachedSearch({ ...base, barcode }, signal)
      if (result.results.length > 0) return result
    }

    // Last resort: free-text search for the digits, keeping only releases whose barcode really
    // matches (a bare number in `q` can also hit catalogue numbers or track titles).
    const target = params.barcode
    const loose = await this.cachedSearch({ ...base, q: target }, signal)
    const results = loose.results.filter((r) => r.barcodes.some((b) => sameBarcode(b, target)))
    return { results, page: 1, pages: results.length > 0 ? 1 : 0, total: results.length }
  }

  async release(discogsId: number, currency = 'EUR', signal?: AbortSignal): Promise<ReleaseDetails> {
    if (!Number.isInteger(discogsId) || discogsId <= 0) throw new ApiError('bad_request', 'Invalid release id')
    const curr = currency.toUpperCase()
    if (!(DISCOGS_CURRENCIES as readonly string[]).includes(curr)) {
      throw new ApiError('bad_request', `Currency must be one of ${DISCOGS_CURRENCIES.join(', ')}`)
    }
    const key = `release:${discogsId}:${curr}`
    const cached = this.cache.get<ReleaseDetails>(key)
    if (cached) return cached
    const details = detailsFromRelease(await this.client.release(discogsId, curr, signal), curr)
    this.cache.put(key, details)
    return details
  }

  /** Discogs candidates for what Claude read: precise search first, then looser fallbacks. */
  async matchCandidates(
    identification: { artist: string | null; title: string | null; visibleText: string },
    format: CoverFormat,
    signal?: AbortSignal,
  ): Promise<ReleaseSummary[]> {
    const attempts: SearchParams[] = []
    const { artist, title, visibleText } = identification
    if (artist && title) attempts.push({ artist, title, format })
    if (artist || title) attempts.push({ q: [artist, title].filter(Boolean).join(' '), format })
    const text = visibleText.replace(/\s*\|\s*/g, ' ').trim()
    if (text) attempts.push({ q: text.split(/\s+/).slice(0, 8).join(' '), format })

    const seen = new Set<number>()
    const candidates: ReleaseSummary[] = []
    for (const params of attempts) {
      const { results } = await this.search(params, signal)
      for (const r of results) {
        if (seen.has(r.discogsId)) continue
        seen.add(r.discogsId)
        candidates.push(r)
        if (candidates.length >= MAX_IDENTIFY_CANDIDATES) return candidates
      }
      if (candidates.length > 0) return candidates
    }
    return candidates
  }

  async identify(image: Blob, format: CoverFormat, signal?: AbortSignal): Promise<IdentifyResponse> {
    if (!this.anthropicKey) throw new ApiError('not_configured', 'Cover recognition needs an Anthropic API key')
    if (!ACCEPTED_IMAGE_TYPES.has(image.type)) throw new ApiError('unsupported_media_type', 'Image must be JPEG, PNG or WebP')
    if (image.size === 0) throw new ApiError('bad_request', 'Image is empty')
    if (image.size > MAX_IMAGE_BYTES) throw new ApiError('payload_too_large', 'Image is too large')

    const identification = await identifyCover({
      apiKey: this.anthropicKey,
      imageBase64: toBase64(await image.arrayBuffer()),
      mediaType: image.type,
      format,
      fetchImpl: this.fetchImpl,
      signal,
    })
    if (!identification.artist && !identification.title && !identification.visibleText) {
      throw new ApiError('not_recognized', 'Nothing legible was found on the cover')
    }
    const candidates = await this.matchCandidates(identification, format, signal)
    return { identification, candidates }
  }
}
