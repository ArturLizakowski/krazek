import type {
  ApiErrorCode,
  CoverFormat,
  HealthResponse,
  IdentifyResponse,
  ReleaseDetails,
  SearchParams,
  SearchResponse,
} from '../../shared/apiTypes'
import type { MessageKey } from '../i18n/translate'

export interface RequestOptions {
  signal?: AbortSignal
}

/** Everything the UI needs from the backend. Implemented by HttpApiClient and MockApiClient. */
export interface ApiClient {
  readonly mode: 'live' | 'mock'
  /** Base URL of the live API (empty in mock mode). */
  readonly baseUrl: string
  health(options?: RequestOptions): Promise<HealthResponse>
  search(params: SearchParams, options?: RequestOptions): Promise<SearchResponse>
  getRelease(discogsId: number, options?: RequestOptions & { currency?: string }): Promise<ReleaseDetails>
  identify(image: Blob, format: CoverFormat, options?: RequestOptions): Promise<IdentifyResponse>
}

export type ClientErrorCode = ApiErrorCode | 'network' | 'offline' | 'timeout' | 'aborted' | 'invalid_response'

export class ApiError extends Error {
  readonly code: ClientErrorCode
  readonly status?: number
  readonly retryAfter?: number

  constructor(code: ClientErrorCode, message?: string, options: { status?: number; retryAfter?: number } = {}) {
    super(message ?? code)
    this.name = 'ApiError'
    this.code = code
    this.status = options.status
    this.retryAfter = options.retryAfter
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof ApiError && error.code === 'aborted') ||
    (error instanceof DOMException && error.name === 'AbortError')
  )
}

const MESSAGE_BY_CODE: Partial<Record<ClientErrorCode, MessageKey>> = {
  network: 'error.network',
  offline: 'error.offline',
  timeout: 'error.timeout',
  upstream_timeout: 'error.timeout',
  not_found: 'error.notFound',
  not_recognized: 'error.notRecognized',
  payload_too_large: 'error.tooLarge',
  unsupported_media_type: 'error.unsupportedMedia',
  bad_request: 'error.badRequest',
  not_configured: 'error.notConfigured',
  forbidden: 'error.forbidden',
  unauthorized: 'error.unauthorized',
}

/** Human readable, translated message for any error thrown by an ApiClient. */
export function describeApiError(t: (key: MessageKey, vars?: Record<string, string | number>) => string, error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'rate_limited') return t('error.rateLimited', { seconds: error.retryAfter ?? 60 })
    const key = MESSAGE_BY_CODE[error.code]
    if (key) return t(key)
    return t('error.server')
  }
  return t('state.error.generic')
}
