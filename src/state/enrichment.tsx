import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, isAbortError } from '../api'
import { db } from '../db/db'
import { releaseFromDetails, upsertRelease } from '../db/repo'
import { useApi } from './api'
import { useSettings } from './settings'

export interface EnrichmentProgress {
  running: boolean
  done: number
  failed: number
  total: number
  /** Set after a run ends (not after stop). */
  finished: boolean
}

interface EnrichmentContextValue {
  progress: EnrichmentProgress
  start: () => Promise<void>
  stop: () => void
}

const EnrichmentContext = createContext<EnrichmentContextValue | null>(null)

const IDLE: EnrichmentProgress = { running: false, done: 0, failed: 0, total: 0, finished: false }

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/**
 * Background job that downloads full Discogs data (cover, tracklist, prices) for partial
 * releases, e.g. after a CSV import. Throttled to stay under the API's per-device limit.
 */
export function EnrichmentProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const { settings } = useSettings()
  const [progress, setProgress] = useState<EnrichmentProgress>(IDLE)
  const controllerRef = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
    setProgress((p) => ({ ...p, running: false }))
  }, [])

  const start = useCallback(async () => {
    if (controllerRef.current) return
    const controller = new AbortController()
    controllerRef.current = controller
    const pending = await db.releases.filter((r) => !r.fetchedAt).toArray()
    let done = 0
    let failed = 0
    setProgress({ running: true, done, failed, total: pending.length, finished: false })
    const pause = api.mode === 'live' ? 1100 : 0

    for (const release of pending) {
      if (controller.signal.aborted) break
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const details = await api.getRelease(release.discogsId, {
            currency: settings.marketCurrency,
            signal: controller.signal,
          })
          await upsertRelease(releaseFromDetails(details))
          done++
          break
        } catch (error) {
          if (controller.signal.aborted || isAbortError(error)) break
          if (error instanceof ApiError && error.code === 'rate_limited' && attempt === 0) {
            await sleep((error.retryAfter ?? 60) * 1000, controller.signal)
            continue
          }
          // Stop the whole run when every next request would fail the same way
          // (no network, or the server has no Discogs token configured).
          if (
            error instanceof ApiError &&
            (error.code === 'offline' || error.code === 'network' || error.code === 'not_configured')
          ) {
            controller.abort()
            break
          }
          failed++
          break
        }
      }
      setProgress({ running: !controller.signal.aborted, done, failed, total: pending.length, finished: false })
      await sleep(pause, controller.signal)
    }

    const completed = !controller.signal.aborted
    if (controllerRef.current === controller) controllerRef.current = null
    setProgress({ running: false, done, failed, total: pending.length, finished: completed })
  }, [api, settings.marketCurrency])

  const value = useMemo(() => ({ progress, start, stop }), [progress, start, stop])
  return <EnrichmentContext.Provider value={value}>{children}</EnrichmentContext.Provider>
}

export function useEnrichment(): EnrichmentContextValue {
  const ctx = useContext(EnrichmentContext)
  if (!ctx) throw new Error('useEnrichment must be used inside EnrichmentProvider')
  return ctx
}
