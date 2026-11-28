import type {
  ApiErrorBody,
  CoverFormat,
  HealthResponse,
  IdentifyResponse,
  ReleaseDetails,
  SearchParams,
  SearchResponse,
} from '../../shared/apiTypes'
import { ApiError, type ApiClient, type RequestOptions } from './client'

interface HttpApiClientOptions {
  baseUrl: string
  deviceId: string
  fetchImpl?: typeof fetch
  /** Default timeout for JSON requests. */
  timeoutMs?: number
  /** Timeout for /identify (vision models are slower). */
  identifyTimeoutMs?: number
  isOnline?: () => boolean
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

export function buildSearchQuery(params: SearchParams): string {
  const query = new URLSearchParams()
  for (const key of ['q', 'artist', 'title', 'catno', 'barcode', 'format'] as const) {
    const value = params[key]?.trim()
    if (value) query.set(key, value)
  }
  if (params.page && params.page > 1) query.set('page', String(params.page))
  return query.toString()
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as ApiErrorBody).error?.code === 'string'
  )
}

export class HttpApiClient implements ApiClient {
  readonly mode = 'live' as const
  readonly baseUrl: string
  private readonly deviceId: string
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number
  private readonly identifyTimeoutMs: number
  private readonly isOnline: () => boolean

  constructor(options: HttpApiClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl)
    this.deviceId = options.deviceId
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args))
    this.timeoutMs = options.timeoutMs ?? 20_000
    this.identifyTimeoutMs = options.identifyTimeoutMs ?? 60_000
    this.isOnline = options.isOnline ?? (() => navigator.onLine)
  }

  health(options?: RequestOptions) {
    return this.request<HealthResponse>('/health', { method: 'GET' }, options)
  }

  search(params: SearchParams, options?: RequestOptions) {
    return this.request<SearchResponse>(`/search?${buildSearchQuery(params)}`, { method: 'GET' }, options)
  }

  getRelease(discogsId: number, options?: RequestOptions & { currency?: string }) {
    const query = options?.currency ? `?currency=${encodeURIComponent(options.currency)}` : ''
    return this.request<ReleaseDetails>(`/release/${discogsId}${query}`, { method: 'GET' }, options)
  }

  identify(image: Blob, format: CoverFormat, options?: RequestOptions) {
    const body = new FormData()
    body.set('format', format)
    body.set('image', image, 'cover.jpg')
    return this.request<IdentifyResponse>('/identify', { method: 'POST', body }, options, this.identifyTimeoutMs)
  }

  private async request<T>(
    path: string,
    init: RequestInit,
    options: RequestOptions = {},
    timeoutMs = this.timeoutMs,
  ): Promise<T> {
    if (!this.isOnline()) throw new ApiError('offline')

    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    const onAbort = () => controller.abort()
    if (options.signal?.aborted) controller.abort()
    options.signal?.addEventListener('abort', onAbort, { once: true })

    let response: Response
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: { Accept: 'application/json', 'X-Device-Id': this.deviceId },
      })
    } catch (error) {
      if (options.signal?.aborted) throw new ApiError('aborted')
      if (timedOut) throw new ApiError('timeout')
      throw new ApiError('network', error instanceof Error ? error.message : undefined)
    } finally {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      payload = undefined
    }

    if (!response.ok) {
      const headerRetry = Number(response.headers.get('Retry-After'))
      if (isErrorBody(payload)) {
        throw new ApiError(payload.error.code, payload.error.message, {
          status: response.status,
          retryAfter: payload.error.retryAfter ?? (Number.isFinite(headerRetry) ? headerRetry : undefined),
        })
      }
      const code = response.status === 404 ? 'not_found' : response.status === 429 ? 'rate_limited' : 'upstream_error'
      throw new ApiError(code, `HTTP ${response.status}`, {
        status: response.status,
        retryAfter: Number.isFinite(headerRetry) && headerRetry > 0 ? headerRetry : undefined,
      })
    }

    if (payload === undefined) throw new ApiError('invalid_response', 'Response is not JSON', { status: response.status })
    return payload as T
  }
}
