import type { ReactNode } from 'react'
import { ScreenHeader } from '../components/ScreenHeader'
import { AddSquareIcon, CheckIcon, ShareIcon } from '../components/icons'
import { isAndroid, isIOS, isStandalone } from '../lib/platform'
import { useT } from '../state/i18n'
import { useInstallPrompt } from '../state/install'

function Step({ n, icon, children }: { n: number; icon?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-contrast">
        {n}
      </span>
      <p className="flex-1 pt-1.5">{children}</p>
      {icon && <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-accent">{icon}</span>}
    </li>
  )
}

/** "Add to Home Screen" instructions per platform. */
export function InstallPage() {
  const { t } = useT()
  const { canPrompt, install, justInstalled } = useInstallPrompt()
  const ios = isIOS()
  const android = isAndroid()

  const iosSteps = (
    <ol className="space-y-5" data-testid="install-ios">
      <Step n={1} icon={<ShareIcon />}>
        {t('install.ios.step1')}
      </Step>
      <Step n={2} icon={<AddSquareIcon />}>
        {t('install.ios.step2')}
      </Step>
      <Step n={3}>{t('install.ios.step3')}</Step>
    </ol>
  )

  const otherSteps = (
    <div className="space-y-4">
      {canPrompt && (
        <button type="button" className="btn-primary w-full" onClick={() => void install()}>
          <AddSquareIcon size={20} /> {t('install.android.button')}
        </button>
      )}
      <p className="text-muted">{android ? t('install.android.manual') : t('install.desktop')}</p>
    </div>
  )

  return (
    <>
      <ScreenHeader title={t('install.title')} back backTo="/settings" />
      <div className="mx-auto max-w-3xl space-y-5 p-4 pb-10">
        {isStandalone() || justInstalled ? (
          <div className="card flex items-center gap-3 p-4" data-testid="install-done">
            <span className="flex size-10 items-center justify-center rounded-full bg-success text-white">
              <CheckIcon />
            </span>
            <p className="font-medium">{t('install.installed')}</p>
          </div>
        ) : (
          <>
            <p className="text-lg">{t('install.intro')}</p>
            <section className="card p-5">{ios ? iosSteps : otherSteps}</section>
            {ios && <p className="text-sm text-muted">{t('install.ios.note')}</p>}
            <details className="card p-4">
              <summary className="min-h-11 cursor-pointer font-medium">{ios ? 'Android / desktop' : 'iPhone / iPad'}</summary>
              <div className="pt-4">{ios ? otherSteps : iosSteps}</div>
            </details>
          </>
        )}
      </div>
    </>
  )
}
