import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

export interface ToastAction {
  label: string
  onClick: () => void
}

interface Toast {
  id: number
  message: string
  tone: 'info' | 'error'
  action?: ToastAction
}

interface ToastContextValue {
  show: (message: string, options?: { tone?: Toast['tone']; action?: ToastAction; durationMs?: number }) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const show = useCallback<ToastContextValue['show']>(
    (message, options = {}) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-2), { id, message, tone: options.tone ?? 'info', action: options.action }])
      const duration = options.durationMs ?? (options.action ? 8000 : 3500)
      if (duration > 0) window.setTimeout(() => dismiss(id), duration)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4"
        style={{ bottom: 'calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 0.75rem)' }}
        aria-live="polite"
        role="status"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 shadow-lg ${
              toast.tone === 'error' ? 'bg-danger text-white' : 'bg-text text-bg'
            }`}
          >
            <p className="flex-1 text-sm">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 text-sm font-semibold underline-offset-2 hover:underline"
                onClick={() => {
                  toast.action?.onClick()
                  dismiss(toast.id)
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
