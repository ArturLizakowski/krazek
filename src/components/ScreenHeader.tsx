import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useT } from '../state/i18n'
import { ChevronLeftIcon } from './icons'

interface ScreenHeaderProps {
  title: string
  subtitle?: ReactNode
  /** Show a back button. `true` = history back (falls back to `backTo`). */
  back?: boolean
  backTo?: string
  actions?: ReactNode
  /** Large title (tab roots) vs compact title (pushed screens). */
  large?: boolean
}

export function ScreenHeader({ title, subtitle, back, backTo = '/', actions, large }: ScreenHeaderProps) {
  const { t } = useT()
  const navigate = useNavigate()

  const goBack = () => {
    // history.state.idx is maintained by React Router; 0 means this is the first entry.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) void navigate(-1)
    else void navigate(backTo, { replace: true })
  }

  return (
    <header
      className="sticky top-0 z-20 border-b border-border/60 bg-bg/90 backdrop-blur-md"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="mx-auto flex min-h-14 max-w-3xl items-center gap-1 px-2">
        {back && (
          <button type="button" className="icon-btn" onClick={goBack} aria-label={t('common.back')}>
            <ChevronLeftIcon />
          </button>
        )}
        <div className={`min-w-0 flex-1 ${back ? '' : 'pl-2'}`}>
          <h1 className={`truncate font-bold ${large ? 'text-2xl' : 'text-lg'}`}>{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </header>
  )
}
