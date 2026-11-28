import type {
  CoverFormat,
  HealthResponse,
  IdentifyResponse,
  ReleaseDetails,
  ReleaseSummary,
  SearchParams,
  SearchResponse,
} from '../../../shared/apiTypes'
import { MAX_IDENTIFY_CANDIDATES } from '../../../shared/apiTypes'
import { sameBarcode } from '../../../shared/barcode'
import { matchesQuery } from '../../lib/text'
import { ApiError, type ApiClient, type RequestOptions } from '../client'
import { placeholderCover } from './covers'
import { FIXTURE_RELEASES, type FixtureRelease } from './fixtures'

const PAGE_SIZE = 10

/** Rough EUR exchange rates, only to make synthetic prices look plausible per currency. */
const EUR_RATES: Record<string, number> = {
  EUR: 1,
  USD: 1.08,
  GBP: 0.85,
  CAD: 1.5,
  AUD: 1.65,
  JPY: 160,
  CHF: 0.95,
  MXN: 19,
  BRL: 5.5,
  NZD: 1.8,
  SEK: 11.5,
  ZAR: 20,
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new ApiError('aborted'))
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new ApiError('aborted'))
      },
      { once: true },
    )
  })
}

function cover(fixture: FixtureRelease): string {
  return placeholderCover(fixture.discogsId, fixture.artist, fixture.title)
}

export function toSummary(fixture: FixtureRelease): ReleaseSummary {
  const label = fixture.labels[0]
  const image = cover(fixture)
  return {
    discogsId: fixture.discogsId,
    artist: fixture.artist,
    title: fixture.title,
    year: fixture.year,
    country: fixture.country,
    label: label?.name,
    catalogNumber: label?.catalogNumber,
    format: fixture.format,
    formatDetails: fixture.formatDetails,
    thumbUrl: image,
    coverUrl: image,
    barcodes: fixture.barcodes,
  }
}

function syntheticMarket(discogsId: number, currency: string): ReleaseDetails['market'] {
  const forSale = discogsId % 23
  if (forSale === 0) return { currency, numForSale: 0 }
  const eur = 14 + (discogsId % 5300) / 100
  const rate = EUR_RATES[currency] ?? 1
  const amount = Math.round(eur * rate * (currency === 'JPY' ? 1 : 100)) / (currency === 'JPY' ? 1 : 100)
  return { currency, numForSale: forSale, lowestPrice: { amount, currency } }
}

export interface MockApiClientOptions {
  latencyMs?: number
  fixtures?: FixtureRelease[]
}

/** In-memory API used when no backend URL is configured ("demo mode"). */
export class MockApiClient implements ApiClient {
  readonly mode = 'mock' as const
  readonly baseUrl = ''
  private readonly latencyMs: number
  private readonly fixtures: FixtureRelease[]

  constructor(options: MockApiClientOptions = {}) {
    this.latencyMs = options.latencyMs ?? 450
    this.fixtures = options.fixtures ?? FIXTURE_RELEASES
  }

  async health(options?: RequestOptions): Promise<HealthResponse> {
    await delay(this.latencyMs / 3, options?.signal)
    return { status: 'ok', version: 'mock', services: { discogs: true, vision: true } }
  }

  async search(params: SearchParams, options?: RequestOptions): Promise<SearchResponse> {
    await delay(this.latencyMs, options?.signal)
    this.assertOnline()
    const hasQuery = [params.q, params.artist, params.title, params.catno, params.barcode].some((v) => v?.trim())
    if (!hasQuery) throw new ApiError('bad_request', 'At least one search parameter is required', { status: 400 })

    const matches = this.fixtures.filter((f) => {
      if (params.format && f.format !== params.format) return false
      if (params.barcode && !f.barcodes.some((b) => sameBarcode(b, params.barcode!))) return false
      if (params.artist && !matchesQuery(`${f.artist} ${f.artistCredit}`, params.artist)) return false
      if (params.title && !matchesQuery(f.title, params.title)) return false
      if (params.catno && !f.labels.some((l) => l.catalogNumber && matchesQuery(l.catalogNumber, params.catno!)))
        return false
      if (params.q) {
        const haystack = [f.artist, f.artistCredit, f.title, ...f.labels.map((l) => `${l.name} ${l.catalogNumber ?? ''}`)]
        if (!matchesQuery(haystack.join(' '), params.q)) return false
      }
      return true
    })

    const page = Math.max(1, params.page ?? 1)
    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
    const results = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toSummary)
    return { results, page, pages, total: matches.length }
  }

  async getRelease(discogsId: number, options?: RequestOptions & { currency?: string }): Promise<ReleaseDetails> {
    await delay(this.latencyMs, options?.signal)
    this.assertOnline()
    const fixture = this.fixtures.find((f) => f.discogsId === discogsId)
    if (!fixture) throw new ApiError('not_found', `Release ${discogsId} not found`, { status: 404 })
    const image = cover(fixture)
    return {
      ...fixture,
      coverUrl: image,
      thumbUrl: image,
      discogsUrl: `https://www.discogs.com/release/${fixture.discogsId}`,
      market: syntheticMarket(discogsId, options?.currency ?? 'EUR'),
      fetchedAt: new Date().toISOString(),
    }
  }

  async identify(image: Blob, format: CoverFormat, options?: RequestOptions): Promise<IdentifyResponse> {
    await delay(this.latencyMs * 2, options?.signal)
    this.assertOnline()
    const pool = this.fixtures.filter((f) => f.format === format)
    if (pool.length === 0) {
      return { identification: { artist: null, title: null, confidence: 0.12, visibleText: '' }, candidates: [] }
    }
    // Deterministic "recognition": the photo size picks the release.
    const best = pool[image.size % pool.length]!
    const others = pool.filter((f) => f !== best && f.artist === best.artist)
    const candidates = [best, ...others].slice(0, MAX_IDENTIFY_CANDIDATES).map(toSummary)
    return {
      identification: {
        artist: best.artist,
        title: best.title,
        confidence: 0.86,
        visibleText: `${best.artist.toUpperCase()} | ${best.title.toUpperCase()}`,
      },
      candidates,
    }
  }

  private assertOnline() {
    if (typeof navigator !== 'undefined' && !navigator.onLine) throw new ApiError('offline')
  }
}
