import { vi } from 'vitest'
import { MemoryCache } from '../src/cache'
import type { DiscogsRelease, DiscogsSearchResponse } from '../src/discogs'
import type { Env, RateLimiter } from '../src/env'
import { handle } from '../src/index'
import { MemoryRateLimiter, type Limiters } from '../src/rateLimit'

export const ORIGIN = 'https://krazek.example'
export const DEVICE = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e'

export const env: Env = {
  DISCOGS_TOKEN: 'discogs-test-token',
  ANTHROPIC_API_KEY: 'anthropic-test-key',
  ALLOWED_ORIGINS: `${ORIGIN},https://*.krazek.pages.dev`,
  CLAUDE_MODEL: 'claude-test-model',
  DISCOGS_USER_AGENT: 'KrazekTest/1.0',
}

export const searchHit = (overrides: Partial<DiscogsSearchResponse['results'][number]> = {}) => ({
  id: 24909491,
  type: 'release',
  title: 'Kali (15) - V8T',
  year: '2022',
  country: 'Poland',
  format: ['Vinyl', 'LP', 'Album'],
  label: ['Ganja Mafia Label'],
  catno: 'GML014LP',
  barcode: ['5 902898 173314', '5902898173314'],
  thumb: 'https://i.discogs.com/thumb.jpg',
  cover_image: 'https://i.discogs.com/cover.jpg',
  ...overrides,
})

export const searchResponse = (results: ReturnType<typeof searchHit>[]): DiscogsSearchResponse => ({
  pagination: { page: 1, pages: results.length ? 1 : 0, per_page: 20, items: results.length },
  results,
})

export const rawRelease: DiscogsRelease = {
  id: 24909491,
  title: 'V8T',
  artists: [{ name: 'Kali (15)', anv: '', join: '' }],
  labels: [{ name: 'Ganja Mafia Label', catno: 'GML014LP' }],
  formats: [{ name: 'Vinyl', qty: '2', descriptions: ['LP', 'Album'], text: 'Red' }],
  year: 2022,
  released: '2022-05-13',
  country: 'Poland',
  genres: ['Hip Hop'],
  styles: ['Conscious'],
  tracklist: [
    { position: '', type_: 'heading', title: 'LP 1', duration: '' },
    { position: 'A1', type_: 'track', title: 'Intro', duration: '1:52' },
  ],
  identifiers: [
    { type: 'Barcode', value: '5 902898 173314' },
    { type: 'Matrix / Runout', value: 'V12345 A1' },
  ],
  images: [
    { type: 'secondary', uri: 'https://i.discogs.com/back.jpg', uri150: 'https://i.discogs.com/back150.jpg' },
    { type: 'primary', uri: 'https://i.discogs.com/front.jpg', uri150: 'https://i.discogs.com/front150.jpg' },
  ],
  lowest_price: 31.499,
  num_for_sale: 7,
  uri: 'https://www.discogs.com/release/24909491-Kali-V8T',
}

export type FetchHandler = (url: URL, init: RequestInit) => Response | Promise<Response>

/** A fetch mock routed by URL; records every call. */
export function mockFetch(handler: FetchHandler) {
  return vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => handler(new URL(String(input)), init))
}

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

export function freshLimiters(overrides: Partial<Limiters> = {}): Limiters {
  return {
    general: new MemoryRateLimiter(60, 60_000),
    identify: new MemoryRateLimiter(6, 60_000),
    ip: new MemoryRateLimiter(300, 60_000),
    ...overrides,
  }
}

export const denyAll: RateLimiter = { limit: async () => ({ success: false }) }

export function request(path: string, init: RequestInit & { origin?: string | null; device?: string | null } = {}) {
  const { origin = ORIGIN, device = DEVICE, headers, ...rest } = init
  const h = new Headers(headers)
  if (origin) h.set('Origin', origin)
  if (device) h.set('X-Device-Id', device)
  h.set('CF-Connecting-IP', '203.0.113.7')
  return new Request(`https://api.krazek.example${path}`, { ...rest, headers: h })
}

export function call(
  req: Request,
  fetchImpl: ReturnType<typeof mockFetch>,
  options: { env?: Env; limiters?: Limiters; cache?: MemoryCache } = {},
) {
  return handle(req, options.env ?? env, {
    deps: { fetch: fetchImpl as unknown as typeof fetch, cache: options.cache ?? new MemoryCache() },
    limiters: options.limiters ?? freshLimiters(),
  })
}
