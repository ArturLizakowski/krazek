import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbortError } from '../api/client'

export type AsyncState<T> =
  | { status: 'idle'; data?: undefined; error?: undefined }
  | { status: 'loading'; data?: T; error?: undefined }
  | { status: 'success'; data: T; error?: undefined }
  | { status: 'error'; data?: T; error: unknown }

interface Settled<T> {
  key: string
  token: number
  data?: T
  error?: unknown
  ok: boolean
}

/**
 * Runs `fn` whenever `key` changes (null = don't run). Aborts the previous run,
 * keeps the last data while reloading, and exposes `reload()`.
 */
export function useAsync<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>) {
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [token, setToken] = useState(0)
  const fnRef = useRef(fn)

  useEffect(() => {
    fnRef.current = fn
  })

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    fnRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ key, token, data, ok: true })
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return
        setSettled((prev) => ({ key, token, error, data: prev?.data, ok: false }))
      },
    )
    return () => controller.abort()
  }, [key, token])

  const reload = useCallback(() => setToken((n) => n + 1), [])

  let state: AsyncState<T>
  if (key === null) state = { status: 'idle' }
  else if (!settled || settled.key !== key || settled.token !== token) state = { status: 'loading', data: settled?.data }
  else if (settled.ok) state = { status: 'success', data: settled.data as T }
  else state = { status: 'error', error: settled.error, data: settled.data }

  return { ...state, reload }
}
