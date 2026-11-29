import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { DirectApiClient } from '../api/direct'
import { DiscogsService } from './service'
import { jsonResponse, rawRelease, searchHit, searchResponse } from './testFixtures'

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>

function fakeFetch(handler: Handler) {
  return vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => handler(new URL(String(input)), init))
}

describe('DiscogsService (browser → Discogs)', () => {
  it('sends the token as a query parameter and no custom headers (no CORS preflight)', async () => {
    const fetchImpl = fakeFetch(() => jsonResponse(searchResponse([searchHit()])))
    const service = new DiscogsService({ discogsToken: 'AbC123', fetchImpl })
    const result = await service.search({ q: 'kali' })
    expect(result.results[0]).toMatchObject({ discogsId: 24909491, artist: 'Kali', title: 'V8T' })
    const [url, init] = fetchImpl.mock.calls[0]!
    const parsed = new URL(String(url))
    expect(parsed.origin + parsed.pathname).toBe('https://api.discogs.com/database/search')
    expect(parsed.searchParams.get('token')).toBe('AbC123')
    expect(parsed.searchParams.get('type')).toBe('release')
    expect(init?.headers).toBeUndefined()
  })

  it('tries the other UPC/EAN spelling, then the spaced one, then a filtered free-text search', async () => {
    const seen: string[] = []
    const fetchImpl = fakeFetch((url) => {
      seen.push(url.searchParams.get('barcode') ?? `q=${url.searchParams.get('q')}`)
      if (url.searchParams.get('q') === '093624905592') {
        return jsonResponse(
          searchResponse([
            searchHit({ id: 1, barcode: ['0 93624 90559 2'] }),
            searchHit({ id: 2, catno: '093624905592', barcode: ['5 900000 000000'] }),
          ]),
        )
      }
      return jsonResponse(searchResponse([]))
    })
    const service = new DiscogsService({ discogsToken: 't0k', fetchImpl })
    const result = await service.search({ barcode: '093624905592' })
    expect(seen).toEqual(['093624905592', '0093624905592', '0 93624 90559 2', 'q=093624905592'])
    expect(result.results.map((r) => r.discogsId)).toEqual([1])
  })

  it('caches repeated searches and validates parameters', async () => {
    const fetchImpl = fakeFetch(() => jsonResponse(searchResponse([searchHit()])))
    const service = new DiscogsService({ discogsToken: 't0k', fetchImpl })
    await service.search({ q: 'kali' })
    await service.search({ q: 'kali' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await expect(service.search({})).rejects.toMatchObject({ code: 'bad_request' })
    await expect(service.search({ barcode: '12' })).rejects.toMatchObject({ code: 'bad_request' })
  })

  it('normalises release details with prices in the chosen currency', async () => {
    const fetchImpl = fakeFetch((url) => {
      expect(url.pathname).toBe('/releases/24909491')
      expect(url.searchParams.get('curr_abbr')).toBe('USD')
      return jsonResponse(rawRelease)
    })
    const details = await new DiscogsService({ discogsToken: 't0k', fetchImpl }).release(24909491, 'usd')
    expect(details).toMatchObject({ artist: 'Kali', title: 'V8T', market: { numForSale: 7, currency: 'USD' } })
  })

  it('maps Discogs errors to app errors', async () => {
    const make = (status: number, headers: Record<string, string> = {}) =>
      new DiscogsService({ discogsToken: 't0k', fetchImpl: fakeFetch(() => jsonResponse({}, status, headers)) })
    await expect(make(401).release(1)).rejects.toMatchObject({ code: 'unauthorized' })
    await expect(make(404).release(1)).rejects.toMatchObject({ code: 'not_found' })
    await expect(make(429, { 'Retry-After': '42' }).release(1)).rejects.toMatchObject({ code: 'rate_limited', retryAfter: 42 })
    await expect(make(500).release(1)).rejects.toMatchObject({ code: 'upstream_error' })
    const offline = new DiscogsService({
      discogsToken: 't0k',
      fetchImpl: fakeFetch(() => {
        throw new TypeError('Failed to fetch')
      }),
    })
    await expect(offline.release(1)).rejects.toBeInstanceOf(ApiError)
  })

  it('identifies a cover with Claude straight from the browser and matches Discogs', async () => {
    const fetchImpl = fakeFetch((url, init) => {
      if (url.hostname === 'api.anthropic.com') {
        const headers = new Headers(init.headers)
        expect(headers.get('x-api-key')).toBe('sk-ant-test')
        expect(headers.get('anthropic-dangerous-direct-browser-access')).toBe('true')
        return jsonResponse({
          content: [{ type: 'tool_use', name: 'report_release', input: { artist: 'Kali', title: 'V8T', confidence: 0.9, visibleText: 'KALI | V8T' } }],
        })
      }
      return jsonResponse(searchResponse([searchHit()]))
    })
    const service = new DiscogsService({ discogsToken: 't0k', anthropicKey: 'sk-ant-test', fetchImpl })
    const image = new Blob([new Uint8Array(2048).fill(7)], { type: 'image/jpeg' })
    const result = await service.identify(image, 'vinyl')
    expect(result.identification).toMatchObject({ artist: 'Kali', title: 'V8T' })
    expect(result.candidates.map((c) => c.discogsId)).toEqual([24909491])
  })

  it('refuses to identify covers without an Anthropic key', async () => {
    const service = new DiscogsService({ discogsToken: 't0k', fetchImpl: fakeFetch(() => jsonResponse({})) })
    await expect(service.identify(new Blob(['x'], { type: 'image/jpeg' }), 'vinyl')).rejects.toMatchObject({
      code: 'not_configured',
    })
  })
})

describe('DirectApiClient', () => {
  it('reports the Discogs account in the connection test', async () => {
    const fetchImpl = fakeFetch((url) => {
      expect(url.pathname).toBe('/oauth/identity')
      return jsonResponse({ id: 1, username: 'ArturLizakowski' })
    })
    const client = new DirectApiClient({ discogsToken: 't0k', fetchImpl })
    await expect(client.health()).resolves.toMatchObject({
      status: 'ok',
      account: 'ArturLizakowski',
      services: { discogs: true, vision: false },
    })
  })
})
