import { Link } from 'react-router'
import { useApi } from '../state/api'
import { useT } from '../state/i18n'
import { AlertIcon } from './icons'

/** Where the "connect to Discogs" instructions live. */
export const CONNECT_LINK = '/settings#connection'

/**
 * Shown on the find-a-release screens while the app runs without a server (demo mode):
 * lookups only search the bundled sample releases, never Discogs, so real records are
 * "not found". Renders nothing in live mode.
 */
export function DemoNotice() {
  const { t } = useT()
  const api = useApi()
  if (api.mode !== 'mock') return null
  return (
    <div className="mx-auto max-w-3xl px-4 pt-3">
      <div role="note" className="card flex items-start gap-3 p-3 text-sm" data-testid="demo-notice">
        <AlertIcon size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1">
          {t('demo.banner')}{' '}
          <Link to={CONNECT_LINK} className="font-semibold text-accent underline underline-offset-2">
            {t('demo.connect')}
          </Link>
        </p>
      </div>
    </div>
  )
}
