import { describe, expect, it, vi } from 'vitest'
import { createTranslator } from '../i18n/translate'
import { ApiError, describeApiError } from './client'
import { buildSearchQuery, HttpApiClient, normalizeBaseUrl } from './http'

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, ...init })
}

function client(fetchImpl: typeof fetch, online = true) {
  return new HttpApiClient({ baseUrl: 'https://api.example.com/', deviceId: 'dev-1', fetchImpl, isOnline: () => online })
}

describe('HttpApiClient', () => {
  it('normalises base URLs and builds search queries', () => {
    expect(normalizeBaseUrl(' https://x.dev/api/ ')).toBe('https://x.dev/api')
    expect(buildSearchQuery({ artist: ' Kali ', title: '', format: 'vinyl', page: 2 })).toBe(
      'artist=Kali&format=vinyl&page=2',
    )
  })

  it('sends the device id and parses JSON', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ results: [], page: 1, pages: 1, total: 0 }))
    const result = await client(fetchImpl as unknown as typeof fetch).search({ barcode: '5902898173314' })
    expect(result.total).toBe(0)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.example.com/search?barcode=5902898173314')
    expect((init.headers as Record<string, string>)['X-Device-Id']).toBe('dev-1')
  })

  it('requests release details with a currency', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ discogsId: 1 }))
    await client(fetchImpl as unknown as typeof fetch).getRelease(1, { currency: 'EUR' })
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('https://api.example.com/release/1?currency=EUR')
  })

  it('uploads the cover as multipart form data', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ identification: {}, candidates: [] }))
    await client(fetchImpl as unknown as typeof fetch).identify(new Blob(['x'], { type: 'image/jpeg' }), 'cd')
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.example.com/identify')
    expect(init.method).toBe('POST')
    const body = init.body as FormData
    expect(body.get('format')).toBe('cd')
    expect(body.get('image')).toBeInstanceOf(Blob)
  })

  it('maps API error bodies to ApiError', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code: 'rate_limited', message: 'slow down', retryAfter: 42 } }, { status: 429 }),
    )
    await expect(client(fetchImpl as unknown as typeof fetch).search({ q: 'x' })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
      retryAfter: 42,
    })
  })

  it('maps non-JSON failures by status', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 404 }))
    await expect(client(fetchImpl as unknown as typeof fetch).getRelease(5)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('reports network failures and offline state', async () => {
    const failing = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(client(failing as unknown as typeof fetch).search({ q: 'x' })).rejects.toMatchObject({ code: 'network' })
    await expect(client(failing as unknown as typeof fetch, false).search({ q: 'x' })).rejects.toMatchObject({
      code: 'offline',
    })
    expect(failing).toHaveBeenCalledTimes(1)
  })

  it('reports aborts as aborted', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    )
    const controller = new AbortController()
    const promise = client(fetchImpl as unknown as typeof fetch).search({ q: 'x' }, { signal: controller.signal })
    controller.abort()
    await expect(promise).rejects.toMatchObject({ code: 'aborted' })
  })
})

describe('describeApiError', () => {
  const { t } = createTranslator('pl')
  it('translates known codes', () => {
    expect(describeApiError(t, new ApiError('rate_limited', '', { retryAfter: 30 }))).toBe(
      'Za dużo zapytań. Spróbuj ponownie za 30 s.',
    )
    expect(describeApiError(t, new ApiError('offline'))).toBe('Brak połączenia z internetem.')
    expect(describeApiError(t, new ApiError('internal'))).toBe('Serwer zwrócił błąd. Spróbuj za chwilę.')
    expect(describeApiError(t, new Error('boom'))).toBe('Wystąpił nieoczekiwany błąd.')
  })
})

describe('resolveApiBaseUrl', () => {
  it('prefers the saved address, then the build-time one, else demo mode', async () => {
    const { resolveApiBaseUrl } = await import('./index')
    expect(resolveApiBaseUrl('https://krazek-api.example.workers.dev/', 'https://other.example')).toBe(
      'https://krazek-api.example.workers.dev',
    )
    expect(resolveApiBaseUrl('', 'https://other.example')).toBe('https://other.example')
    expect(resolveApiBaseUrl('', '')).toBe('')
  })

  it('ignores a Discogs address saved by mistake', async () => {
    const { resolveApiBaseUrl } = await import('./index')
    expect(resolveApiBaseUrl('https://api.discogs.com/oauth/identity', '')).toBe('')
    expect(resolveApiBaseUrl('https://api.discogs.com', 'https://krazek-api.example.workers.dev')).toBe(
      'https://krazek-api.example.workers.dev',
    )
    expect(resolveApiBaseUrl('https://notdiscogs.com.example.org', '')).toBe('https://notdiscogs.com.example.org')
  })
})
