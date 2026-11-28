import type { ReactNode } from 'react'
import { useT } from '../state/i18n'
import { AlertIcon, WifiOffIcon } from './icons'

/** Spinning record: the app's loading indicator. */
export function Spinner({ size = 40, label }: { size?: number; label?: string }) {
  return (
    <span role="status" className="inline-flex flex-col items-center gap-3">
      <span
        className="animate-record groove relative inline-block rounded-full bg-text"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <span className="absolute inset-[34%] rounded-full bg-accent" />
        <span className="absolute inset-[46%] rounded-full bg-bg" />
      </span>
      {label ? <span className="text-sm text-muted">{label}</span> : <span className="sr-only">…</span>}
    </span>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useT()
  return (
    <div className="flex min-h-48 items-center justify-center p-8" data-state="loading">
      <Spinner label={label ?? t('common.loading')} />
    </div>
  )
}

interface MessageStateProps {
  title: string
  body?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  state: 'empty' | 'error' | 'offline'
}

export function MessageState({ title, body, icon, actions, state }: MessageStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center" data-state={state}>
      {icon && <div className="mb-4 text-muted">{icon}</div>}
      <h2 className="text-lg font-semibold">{title}</h2>
      {body && <p className="mt-2 max-w-sm text-muted">{body}</p>}
      {actions && <div className="mt-6 flex w-full max-w-xs flex-col gap-3">{actions}</div>}
    </div>
  )
}

export function EmptyState(props: Omit<MessageStateProps, 'state'>) {
  return <MessageState {...props} state="empty" />
}

export function ErrorState({
  message,
  onRetry,
  title,
}: {
  message?: string
  onRetry?: () => void
  title?: string
}) {
  const { t } = useT()
  return (
    <div role="alert">
      <MessageState
        state="error"
        icon={<AlertIcon size={40} />}
        title={title ?? t('state.error.title')}
        body={message ?? t('state.error.generic')}
        actions={
          onRetry && (
            <button type="button" className="btn-primary" onClick={onRetry}>
              {t('common.retry')}
            </button>
          )
        }
      />
    </div>
  )
}

export function OfflineState({ actions }: { actions?: ReactNode }) {
  const { t } = useT()
  return (
    <MessageState
      state="offline"
      icon={<WifiOffIcon size={40} />}
      title={t('state.offline.title')}
      body={t('state.offline.body')}
      actions={actions}
    />
  )
}
