import { Link } from 'react-router'
import { isIOS, isStandalone } from '../lib/platform'
import { useT } from '../state/i18n'
import { useInstallPrompt } from '../state/install'
import { useSettings } from '../state/settings'
import { AddSquareIcon, CloseIcon } from './icons'

/** Nudges iPhone users (and Chromium users with an install prompt) to add the app to the home screen. */
export function InstallBanner() {
  const { t } = useT()
  const { settings, update } = useSettings()
  const { canPrompt, justInstalled } = useInstallPrompt()

  if (settings.installHintDismissed || justInstalled || isStandalone()) return null
  if (!isIOS() && !canPrompt) return null

  return (
    <aside className="card flex items-center gap-3 p-3" aria-label={t('install.banner')} data-testid="install-banner">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <AddSquareIcon />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t('install.banner')}</p>
        <Link to="/install" className="text-sm font-medium text-accent">
          {t('install.banner.action')}
        </Link>
      </div>
      <button
        type="button"
        className="icon-btn size-11"
        onClick={() => void update('installHintDismissed', true)}
        aria-label={t('install.banner.dismiss')}
      >
        <CloseIcon size={20} />
      </button>
    </aside>
  )
}
