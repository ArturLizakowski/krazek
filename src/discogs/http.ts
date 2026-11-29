import { ApiError } from '../api/client'

/**
 * fetch() with a timeout and an optional caller signal, mapping transport failures to ApiError:
 * caller abort → "aborted", timeout → "timeout", no network → "offline" / "network".
 * (A CORS rejection looks like a network error to the page, too.)
 */
export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', onAbort, { once: true })

  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (signal?.aborted) throw new ApiError('aborted', 'Request was cancelled')
    if (timedOut) throw new ApiError('timeout', 'The server did not respond in time')
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('offline', 'No network')
    throw new ApiError('network', error instanceof Error ? error.message : 'Network error')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}
