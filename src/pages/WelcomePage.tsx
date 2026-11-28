import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { AddSquareIcon, BarcodeIcon, CameraIcon, RecordIcon, UploadIcon } from '../components/icons'
import type { MessageKey } from '../i18n/translate'
import { isIOS, isStandalone } from '../lib/platform'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'

const STEPS: { title: MessageKey; body: MessageKey; icon: ReactNode }[] = [
  { title: 'onboarding.1.title', body: 'onboarding.1.body', icon: <BarcodeIcon size={72} strokeWidth={1.5} /> },
  { title: 'onboarding.2.title', body: 'onboarding.2.body', icon: <CameraIcon size={72} strokeWidth={1.5} /> },
  { title: 'onboarding.3.title', body: 'onboarding.3.body', icon: <RecordIcon size={72} strokeWidth={1.5} /> },
]

/** First-run introduction (full screen, outside the tab layout). */
export function WelcomePage() {
  const { t } = useT()
  const navigate = useNavigate()
  const { update } = useSettings()
  const [index, setIndex] = useState(0)
  const step = STEPS[index]!
  const last = index === STEPS.length - 1
  const showInstall = isIOS() && !isStandalone()

  const finish = async (to: string) => {
    await update('onboardingDone', true)
    void navigate(to, { replace: true })
  }

  return (
    <div
      className="flex h-full flex-col bg-bg"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <header className="flex items-center justify-between px-4 py-3">
        <span className="text-lg font-bold">{t('app.name')}</span>
        {!last && (
          <button type="button" className="btn-ghost min-h-11 px-3" onClick={() => void finish('/collection')}>
            {t('onboarding.skip')}
          </button>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center" aria-live="polite">
        <div className="groove mb-8 flex size-44 items-center justify-center rounded-full bg-surface-2 text-accent shadow-inner">
          {step.icon}
        </div>
        <p className="mb-2 text-sm font-medium text-muted">
          {t('onboarding.progress', { step: index + 1, total: STEPS.length })}
        </p>
        <h1 className="text-3xl leading-tight font-bold">{t(step.title)}</h1>
        <p className="mt-4 text-lg text-muted">{t(step.body)}</p>

        {last && (
          <div className="mt-8 w-full space-y-3">
            <Link
              to="/settings#data"
              className="btn-secondary w-full"
              onClick={(e) => {
                e.preventDefault()
                void finish('/settings#data')
              }}
            >
              <UploadIcon size={20} /> {t('onboarding.import')}
            </Link>
            {showInstall && (
              <Link
                to="/install"
                className="btn-ghost w-full"
                onClick={(e) => {
                  e.preventDefault()
                  void finish('/install')
                }}
              >
                <AddSquareIcon size={20} /> {t('install.title')}
              </Link>
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-md space-y-4 px-6">
        <div className="flex justify-center gap-2" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-accent' : 'w-2 bg-border'}`} />
          ))}
        </div>
        <button
          type="button"
          className="btn-primary w-full"
          onClick={() => (last ? void finish('/collection') : setIndex(index + 1))}
        >
          {last ? t('onboarding.start') : t('onboarding.next')}
        </button>
      </footer>
    </div>
  )
}
