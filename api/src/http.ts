import type { ApiErrorBody, ApiErrorCode } from '../../shared/apiTypes'

export class HttpError extends Error {
  readonly status: number
  readonly code: ApiErrorCode
  readonly retryAfter?: number

  constructor(status: number, code: ApiErrorCode, message: string, retryAfter?: number) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(data), { ...init, headers })
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    const body: ApiErrorBody = {
      error: { code: error.code, message: error.message, ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}) },
    }
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (error.retryAfter) headers['Retry-After'] = String(error.retryAfter)
    return json(body, { status: error.status, headers })
  }
  console.error('Unhandled error', error)
  const body: ApiErrorBody = { error: { code: 'internal', message: 'Internal server error' } }
  return json(body, { status: 500, headers: { 'Cache-Control': 'no-store' } })
}
