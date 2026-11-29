import { describe, expect, it } from 'vitest'
import { MemoryCache } from '../src/cache'
import { MemoryRateLimiter } from '../src/rateLimit'
import {
  call,
  denyAll,
  DEVICE,
  env,
  freshLimiters,
  jsonResponse,
  mockFetch,
  ORIGIN,
  rawRelease,
  request,
  searchHit,
  searchResponse,
} from './helpers'

const discogsOnly = (body: unknown = searchResponse([searchHit()])) =>
  mockFetch((url) => {
    if (url.hostname === 'api.discogs.com') return jsonResponse(url.pathname.startsWith('/releases/') ? rawRelease : body)
    throw new Error(`Unexpected fetch ${url}`)
  })

function imageForm(type = 'image/jpeg', size = 2048, format = 'vinyl') {
  const form = new FormData()
  form.set('format', format)
  form.set('image', new File([new Uint8Array(size).fill(7)], 'cover.jpg', { type }))
  return form
}

describe('routing and CORS', () => {
  it('answers /health with the API version', async () => {
    const res = await call(request('/health'), discogsOnly())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok', version: '0.1.0', services: { discogs: true, vision: true } })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('accepts a token pasted as the whole curl example from Discogs', async () => {
    const seen: string[] = []
    const fetchImpl = mockFetch((_url, init) => {
      seen.push(new Headers(init?.headers).get('Authorization') ?? '')
      return jsonResponse(searchResponse([searchHit()]))
    })
    const pasted = 'curl https://api.discogs.com/oauth/identity -H "Authorization: Discogs token=AbC123xyz"'
    const res = await call(request('/search?q=kali'), fetchImpl, { env: { ...env, DISCOGS_TOKEN: pasted } })
    expect(res.status).toBe(200)
    expect(seen[0]).toBe('Discogs token=AbC123xyz')
    const health = await call(request('/health'), fetchImpl, { env: { ...env, DISCOGS_TOKEN: 'YOUR_TOKEN' } })
    expect(await health.json()).toMatchObject({ services: { discogs: false } })
  })

  it('reports missing credentials in /health without exposing them', async () => {
    const res = await call(request('/health'), discogsOnly(), {
      env: { ...env, DISCOGS_TOKEN: '', ANTHROPIC_API_KEY: '' },
    })
    const body = await res.json()
    expect(body).toMatchObject({ services: { discogs: false, vision: false } })
    expect(JSON.stringify(body)).not.toContain('test-key')
  })

  it('accepts the /api prefix', async () => {
    const res = await call(request('/api/health'), discogsOnly())
    expect(res.status).toBe(200)
  })

  it('answers CORS preflight for allowed origins only', async () => {
    const ok = await call(request('/search', { method: 'OPTIONS' }), discogsOnly())
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Headers')).toContain('X-Device-Id')
    const bad = await call(request('/search', { method: 'OPTIONS', origin: 'https://evil.example' }), discogsOnly())
    expect(bad.status).toBe(403)
  })

  it('rejects requests from other origins', async () => {
    const res = await call(request('/search?q=kali', { origin: 'https://evil.example' }), discogsOnly())
    expect(res.status).toBe(403)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('allows wildcard preview origins', async () => {
    const res = await call(request('/health', { origin: 'https://abc123.krazek.pages.dev' }), discogsOnly())
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://abc123.krazek.pages.dev')
  })

  it('returns a JSON 404 for unknown endpoints', async () => {
    const res = await call(request('/nope'), discogsOnly())
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } })
  })
})

describe('/search', () => {
  it('queries Discogs with the token and User-Agent and normalises results', async () => {
    const fetchImpl = discogsOnly()
    const res = await call(request('/search?artist=Kali&title=V8T&format=vinyl'), fetchImpl)
    expect(res.status).toBe(200)
    const body = (await res.json()) as any
    expect(body).toMatchObject({ page: 1, pages: 1, total: 1 })
    expect(body.results[0]).toMatchObject({ discogsId: 24909491, artist: 'Kali', title: 'V8T', format: 'vinyl' })

    const [url, init] = fetchImpl.mock.calls[0]!
    const discogsUrl = new URL(String(url))
    expect(discogsUrl.pathname).toBe('/database/search')
    expect(discogsUrl.searchParams.get('artist')).toBe('Kali')
    expect(discogsUrl.searchParams.get('release_title')).toBe('V8T')
    expect(discogsUrl.searchParams.get('format')).toBe('Vinyl')
    expect(discogsUrl.searchParams.get('type')).toBe('release')
    const headers = new Headers(init!.headers)
    expect(headers.get('Authorization')).toBe('Discogs token=discogs-test-token')
    expect(headers.get('User-Agent')).toBe('KrazekTest/1.0')
  })

  it('validates parameters', async () => {
    expect((await call(request('/search'), discogsOnly())).status).toBe(400)
    expect((await call(request('/search?barcode=12'), discogsOnly())).status).toBe(400)
    expect((await call(request('/search?q=x&format=8track'), discogsOnly())).status).toBe(400)
    expect((await call(request('/search?q=x&page=0'), discogsOnly())).status).toBe(400)
  })

  it('falls back to the spaced spelling and then to a free-text search filtered by barcode', async () => {
    const seen: string[] = []
    const fetchImpl = mockFetch((url) => {
      seen.push(url.searchParams.get('barcode') ?? `q=${url.searchParams.get('q')}`)
      if (url.searchParams.get('q') === '5902898173314') {
        return jsonResponse(
          searchResponse([
            searchHit({ id: 1, barcode: ['5 902898 173314'] }),
            searchHit({ id: 2, catno: '5902898173314', barcode: ['5 900000 000000'] }),
          ]),
        )
      }
      return jsonResponse(searchResponse([]))
    })
    const res = await call(request('/search?barcode=5902898173314'), fetchImpl)
    const body = (await res.json()) as any
    expect(seen).toEqual(['5902898173314', '5 902898 173314', 'q=5902898173314'])
    expect(body.results.map((r: any) => r.discogsId)).toEqual([1])
    expect(body.total).toBe(1)
  })

  it('retries barcode searches with the other UPC/EAN spelling', async () => {
    const seen: string[] = []
    const fetchImpl = mockFetch((url) => {
      const barcode = url.searchParams.get('barcode')!
      seen.push(barcode)
      return jsonResponse(searchResponse(barcode === '0093624905592' ? [searchHit({ id: 15389727 })] : []))
    })
    const res = await call(request('/search?barcode=093624905592'), fetchImpl)
    const body = (await res.json()) as any
    expect(seen).toEqual(['093624905592', '0093624905592'])
    expect(body.results[0].discogsId).toBe(15389727)
  })

  it('serves repeated searches from the cache', async () => {
    const cache = new MemoryCache()
    const fetchImpl = discogsOnly()
    await call(request('/search?q=kali'), fetchImpl, { cache })
    await call(request('/search?q=kali'), fetchImpl, { cache })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('maps Discogs rate limiting and outages', async () => {
    const limited = await call(request('/search?q=x'), mockFetch(() => new Response('', { status: 429 })))
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    const down = await call(request('/search?q=x'), mockFetch(() => new Response('', { status: 500 })))
    expect(down.status).toBe(502)
    expect(await down.json()).toMatchObject({ error: { code: 'upstream_error' } })
  })

  it('reports a missing Discogs token as not_configured', async () => {
    const res = await call(request('/search?q=x'), discogsOnly(), { env: { ...env, DISCOGS_TOKEN: undefined } })
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: { code: 'not_configured' } })
  })
})

describe('/release/:id', () => {
  it('returns normalised details with market data in the requested currency', async () => {
    const fetchImpl = discogsOnly()
    const res = await call(request('/release/24909491?currency=usd'), fetchImpl)
    expect(res.status).toBe(200)
    const body = (await res.json()) as any
    expect(body).toMatchObject({ discogsId: 24909491, artist: 'Kali', market: { currency: 'USD', numForSale: 7 } })
    const url = new URL(String(fetchImpl.mock.calls[0]![0]))
    expect(url.pathname).toBe('/releases/24909491')
    expect(url.searchParams.get('curr_abbr')).toBe('USD')
  })

  it('validates the id and currency', async () => {
    expect((await call(request('/release/abc'), discogsOnly())).status).toBe(400)
    expect((await call(request('/release/1?currency=PLN'), discogsOnly())).status).toBe(400)
  })

  it('passes through 404 from Discogs', async () => {
    const res = await call(request('/release/999'), mockFetch(() => new Response('', { status: 404 })))
    expect(res.status).toBe(404)
  })
})

describe('rate limiting', () => {
  it('limits per device', async () => {
    const limiters = freshLimiters({ general: new MemoryRateLimiter(2, 60_000) })
    const fetchImpl = discogsOnly()
    const statuses = []
    for (let i = 0; i < 3; i++) statuses.push((await call(request(`/search?q=a${i}`), fetchImpl, { limiters })).status)
    expect(statuses).toEqual([200, 200, 429])
    // Another device is not affected.
    const other = await call(request('/search?q=b', { device: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d' }), fetchImpl, {
      limiters,
    })
    expect(other.status).toBe(200)
  })

  it('falls back to the IP when the device id is missing or invalid', async () => {
    const limiters = freshLimiters({ general: new MemoryRateLimiter(1, 60_000) })
    const fetchImpl = discogsOnly()
    expect((await call(request('/search?q=1', { device: null }), fetchImpl, { limiters })).status).toBe(200)
    expect((await call(request('/search?q=2', { device: 'not-a-uuid' }), fetchImpl, { limiters })).status).toBe(429)
  })

  it('uses the Rate Limiting binding when configured', async () => {
    const res = await call(request('/search?q=x'), discogsOnly(), { limiters: freshLimiters({ ip: denyAll }) })
    expect(res.status).toBe(429)
    expect(await res.json()).toMatchObject({ error: { code: 'rate_limited', retryAfter: 60 } })
  })

  it('does not rate-limit health checks', async () => {
    const res = await call(request('/health'), discogsOnly(), { limiters: freshLimiters({ general: denyAll }) })
    expect(res.status).toBe(200)
  })
})

describe('/identify', () => {
  const claudeReply = (input: Record<string, unknown>) =>
    jsonResponse({ content: [{ type: 'tool_use', name: 'report_release', input }] })

  it('reads the cover with Claude and matches it on Discogs', async () => {
    const fetchImpl = mockFetch(async (url, init) => {
      if (url.hostname === 'api.anthropic.com') {
        const body = JSON.parse(String(init.body))
        expect(body.model).toBe('claude-test-model')
        expect(body.tool_choice).toEqual({ type: 'tool', name: 'report_release' })
        expect(body.messages[0].content[0].source.media_type).toBe('image/jpeg')
        expect(body.messages[0].content[0].source.data.length).toBeGreaterThan(100)
        expect(new Headers(init.headers).get('x-api-key')).toBe('anthropic-test-key')
        return claudeReply({ artist: 'Kali', title: 'V8T', confidence: 0.91, visibleText: 'KALI | V8T' })
      }
      expect(url.searchParams.get('artist')).toBe('Kali')
      expect(url.searchParams.get('format')).toBe('Vinyl')
      return jsonResponse(
        searchResponse([searchHit(), searchHit({ id: 2 }), searchHit({ id: 3 }), searchHit({ id: 4 }), searchHit({ id: 5 }), searchHit({ id: 6 })]),
      )
    })
    const res = await call(request('/identify', { method: 'POST', body: imageForm() }), fetchImpl)
    expect(res.status).toBe(200)
    const body = (await res.json()) as any
    expect(body.identification).toEqual({ artist: 'Kali', title: 'V8T', confidence: 0.91, visibleText: 'KALI | V8T' })
    expect(body.candidates).toHaveLength(5)
  })

  it('falls back to a free-text search when the precise one finds nothing', async () => {
    const queries: string[] = []
    const fetchImpl = mockFetch((url) => {
      if (url.hostname === 'api.anthropic.com') {
        return claudeReply({ artist: null, title: null, confidence: 0.3, visibleText: 'O.S.T.R. | HAOS | Asfalt' })
      }
      queries.push(url.searchParams.get('q') ?? '')
      return jsonResponse(searchResponse([searchHit({ id: 4688671, title: 'O.S.T.R. - HAOS' })]))
    })
    const res = await call(request('/identify', { method: 'POST', body: imageForm('image/png', 100, 'cd') }), fetchImpl)
    const body = (await res.json()) as any
    expect(queries).toEqual(['O.S.T.R. HAOS Asfalt'])
    expect(body.candidates[0].discogsId).toBe(4688671)
  })

  it('returns 422 when nothing is legible', async () => {
    const fetchImpl = mockFetch(() => claudeReply({ artist: null, title: null, confidence: 0, visibleText: '' }))
    const res = await call(request('/identify', { method: 'POST', body: imageForm() }), fetchImpl)
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ error: { code: 'not_recognized' } })
  })

  it('validates uploads', async () => {
    const fetchImpl = discogsOnly()
    const gif = await call(request('/identify', { method: 'POST', body: imageForm('image/gif') }), fetchImpl)
    expect(gif.status).toBe(415)
    const huge = await call(request('/identify', { method: 'POST', body: imageForm('image/jpeg', 4 * 1024 * 1024 + 1) }), fetchImpl)
    expect(huge.status).toBe(413)
    const badFormat = await call(request('/identify', { method: 'POST', body: imageForm('image/jpeg', 10, 'minidisc') }), fetchImpl)
    expect(badFormat.status).toBe(400)
    const json = await call(
      request('/identify', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } }),
      fetchImpl,
    )
    expect(json.status).toBe(415)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('has a stricter per-device limit', async () => {
    const limiters = freshLimiters({ identify: denyAll })
    const res = await call(request('/identify', { method: 'POST', body: imageForm() }), discogsOnly(), { limiters })
    expect(res.status).toBe(429)
  })

  it('requires the Anthropic key', async () => {
    const res = await call(request('/identify', { method: 'POST', body: imageForm() }), discogsOnly(), {
      env: { ...env, ANTHROPIC_API_KEY: undefined },
    })
    expect(res.status).toBe(503)
  })

  it('maps Anthropic failures to upstream errors', async () => {
    const res = await call(
      request('/identify', { method: 'POST', body: imageForm() }),
      mockFetch(() => new Response('overloaded', { status: 529 })),
    )
    expect(res.status).toBe(502)
  })

  it('only accepts POST', async () => {
    const res = await call(request('/identify'), discogsOnly())
    expect(res.status).toBe(405)
    expect(DEVICE).toBeTruthy()
  })
})
