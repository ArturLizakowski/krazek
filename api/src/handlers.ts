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
import { cleanDiscogsToken } from '../../shared/discogsToken'
import type { JsonCache } from './cache'
import { identifyCover } from './claude'
import { DiscogsClient, type DiscogsSearchQuery } from './discogs'
import { DEFAULT_CLAUDE_MODEL, DEFAULT_USER_AGENT, type Env } from './env'
import { HttpError, json } from './http'
import { detailsFromRelease, summaryFromSearch } from './normalize'

export const SEARCH_TTL_SECONDS = 6 * 60 * 60
export const RELEASE_TTL_SECONDS = 6 * 60 * 60
const SEARCH_PAGE_SIZE = 20

const DISCOGS_FORMAT: Record<Exclude<MediaFormat, 'other'>, string> = {
  vinyl: 'Vinyl',
  cd: 'CD',
  cassette: 'Cassette',
}

const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface Deps {
  fetch: typeof fetch
  cache: JsonCache
}

function discogs(env: Env, deps: Deps): DiscogsClient {
  const token = cleanDiscogsToken(env.DISCOGS_TOKEN)
  if (!token) throw new HttpError(503, 'not_configured', 'DISCOGS_TOKEN is not configured')
  return new DiscogsClient({
    token,
    userAgent: env.DISCOGS_USER_AGENT || DEFAULT_USER_AGENT,
    fetchImpl: deps.fetch,
  })
}

function cleanParam(value: string | null, max = 200): string | undefined {
  const v = value?.trim()
  if (!v) return undefined
  if (v.length > max) throw new HttpError(400, 'bad_request', 'Query parameter is too long')
  return v
}

function parseFormat(value: string | null | undefined): Exclude<MediaFormat, 'other'> | undefined {
  if (!value) return undefined
  if (value === 'vinyl' || value === 'cd' || value === 'cassette') return value
  throw new HttpError(400, 'bad_request', 'format must be vinyl, cd or cassette')
}

export function parseSearchParams(url: URL): SearchParams {
  const params: SearchParams = {
    q: cleanParam(url.searchParams.get('q')),
    artist: cleanParam(url.searchParams.get('artist')),
    title: cleanParam(url.searchParams.get('title')),
    catno: cleanParam(url.searchParams.get('catno'), 60),
    barcode: cleanParam(url.searchParams.get('barcode'), 40),
    format: parseFormat(url.searchParams.get('format')),
  }
  if (params.barcode) {
    const digits = digitsOnly(params.barcode)
    if (digits.length < 8 || digits.length > 14) throw new HttpError(400, 'bad_request', 'barcode must have 8–14 digits')
    params.barcode = digits
  }
  const pageRaw = url.searchParams.get('page')
  if (pageRaw !== null) {
    const page = Number(pageRaw)
    if (!Number.isInteger(page) || page < 1 || page > 100) throw new HttpError(400, 'bad_request', 'page must be 1–100')
    params.page = page
  }
  if (!params.q && !params.artist && !params.title && !params.catno && !params.barcode) {
    throw new HttpError(400, 'bad_request', 'Provide at least one of: q, artist, title, catno, barcode')
  }
  return params
}

async function cachedSearch(client: DiscogsClient, cache: JsonCache, query: DiscogsSearchQuery): Promise<SearchResponse> {
  const key = `search:${JSON.stringify(query)}`
  const cached = await cache.get<SearchResponse>(key)
  if (cached) return cached
  const raw = await client.search({ per_page: SEARCH_PAGE_SIZE, ...query })
  const response: SearchResponse = {
    results: raw.results.filter((r) => r.type === 'release').map(summaryFromSearch),
    page: raw.pagination.page,
    pages: raw.pagination.pages,
    total: raw.pagination.items,
  }
  await cache.put(key, response, SEARCH_TTL_SECONDS)
  return response
}

export async function searchReleases(env: Env, deps: Deps, params: SearchParams): Promise<SearchResponse> {
  const client = discogs(env, deps)
  const base: DiscogsSearchQuery = {
    q: params.q,
    artist: params.artist,
    release_title: params.title,
    catno: params.catno,
    format: params.format && params.format !== 'other' ? DISCOGS_FORMAT[params.format] : undefined,
    page: params.page,
  }
  if (!params.barcode) return cachedSearch(client, deps.cache, base)

  // Discogs stores barcodes inconsistently (UPC-A with or without the leading 0, digits with or
  // without the printed spaces): try each spelling, cheapest first, and stop at the first hit.
  const spellings = new Set(barcodeVariants(params.barcode))
  const spaced = spacedBarcode(params.barcode)
  if (spaced) spellings.add(spaced)
  for (const barcode of spellings) {
    const result = await cachedSearch(client, deps.cache, { ...base, barcode })
    if (result.results.length > 0) return result
  }

  // Last resort: free-text search for the digits, keeping only releases whose barcode really
  // matches (a bare number in `q` can also hit catalogue numbers or track titles).
  const target = params.barcode
  const loose = await cachedSearch(client, deps.cache, { ...base, q: target })
  const results = loose.results.filter((r) => r.barcodes.some((b) => sameBarcode(b, target)))
  return { results, page: 1, pages: results.length > 0 ? 1 : 0, total: results.length }
}

export async function handleSearch(url: URL, env: Env, deps: Deps): Promise<Response> {
  const result = await searchReleases(env, deps, parseSearchParams(url))
  return json(result, { headers: { 'Cache-Control': 'private, max-age=300' } })
}

export async function handleRelease(idRaw: string, url: URL, env: Env, deps: Deps): Promise<Response> {
  if (!/^\d{1,10}$/.test(idRaw)) throw new HttpError(400, 'bad_request', 'Release id must be numeric')
  const id = Number(idRaw)
  const currency = (url.searchParams.get('currency') ?? 'EUR').toUpperCase()
  if (!(DISCOGS_CURRENCIES as readonly string[]).includes(currency)) {
    throw new HttpError(400, 'bad_request', `currency must be one of ${DISCOGS_CURRENCIES.join(', ')}`)
  }
  const key = `release:${id}:${currency}`
  let details = await deps.cache.get<ReleaseDetails>(key)
  if (!details) {
    const raw = await discogs(env, deps).release(id, currency)
    details = detailsFromRelease(raw, currency)
    await deps.cache.put(key, details, RELEASE_TTL_SECONDS)
  }
  return json(details, { headers: { 'Cache-Control': 'private, max-age=300' } })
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

/** Discogs candidates for what Claude read: precise search first, then looser fallbacks. */
export async function matchCandidates(
  env: Env,
  deps: Deps,
  identification: { artist: string | null; title: string | null; visibleText: string },
  format: CoverFormat,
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
    const { results } = await searchReleases(env, deps, params)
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

export async function handleIdentify(request: Request, env: Env, deps: Deps): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, 'not_configured', 'ANTHROPIC_API_KEY is not configured')
  if (!cleanDiscogsToken(env.DISCOGS_TOKEN)) throw new HttpError(503, 'not_configured', 'DISCOGS_TOKEN is not configured')

  const declaredLength = Number(request.headers.get('Content-Length') ?? 0)
  if (declaredLength > MAX_IMAGE_BYTES + 64 * 1024) {
    throw new HttpError(413, 'payload_too_large', 'Image is too large')
  }
  const contentType = request.headers.get('Content-Type') ?? ''
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    throw new HttpError(415, 'unsupported_media_type', 'Send multipart/form-data with an image field')
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    throw new HttpError(400, 'bad_request', 'Invalid multipart body')
  }
  const format = parseFormat(String(form.get('format') ?? 'vinyl'))!
  const image = form.get('image')
  if (!image || typeof image === 'string') throw new HttpError(400, 'bad_request', 'Missing image file')
  const file = image as File
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new HttpError(415, 'unsupported_media_type', 'Image must be JPEG, PNG or WebP')
  }
  if (file.size === 0) throw new HttpError(400, 'bad_request', 'Image is empty')
  if (file.size > MAX_IMAGE_BYTES) throw new HttpError(413, 'payload_too_large', 'Image is too large')

  const identification = await identifyCover({
    apiKey: env.ANTHROPIC_API_KEY,
    model: env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL,
    imageBase64: toBase64(await file.arrayBuffer()),
    mediaType: file.type,
    format,
    fetchImpl: deps.fetch,
  })

  if (!identification.artist && !identification.title && !identification.visibleText) {
    throw new HttpError(422, 'not_recognized', 'Nothing legible was found on the cover')
  }

  const candidates = await matchCandidates(env, deps, identification, format)
  const body: IdentifyResponse = { identification, candidates }
  return json(body, { headers: { 'Cache-Control': 'no-store' } })
}
