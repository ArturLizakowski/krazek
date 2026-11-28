import { useEffect, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { DISCOGS_CURRENCIES, type DiscogsCurrency } from '../../shared/apiTypes'
import { ScreenHeader } from '../components/ScreenHeader'
import { ConnectionSection } from '../components/settings/ConnectionSection'
import { DataSection } from '../components/settings/DataSection'
import { AddSquareIcon, ChevronRightIcon } from '../components/icons'
import type { LanguageSetting, ThemeSetting } from '../db/settings'
import { PURCHASE_CURRENCIES } from '../lib/format'
import { isStandalone } from '../lib/platform'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-20 space-y-4 p-4" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Select<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SettingsPage() {
  const { t } = useT()
  const { settings, update } = useSettings()
  const location = useLocation()
  const navigate = useNavigate()

  // <main> is the scroll container, so hash links need a manual scroll.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [location.hash])

  const installed = isStandalone()

  return (
    <>
      <ScreenHeader title={t('settings.title')} large />
      <div className="mx-auto max-w-3xl space-y-4 p-4 pb-10">
        <Section id="appearance" title={t('settings.appearance')}>
          <Select<LanguageSetting>
            label={t('settings.language')}
            value={settings.language}
            onChange={(v) => void update('language', v)}
            options={[
              { value: 'system', label: t('settings.language.system') },
              { value: 'pl', label: 'Polski' },
              { value: 'en', label: 'English' },
            ]}
          />
          <Select<ThemeSetting>
            label={t('settings.theme')}
            value={settings.theme}
            onChange={(v) => void update('theme', v)}
            options={[
              { value: 'system', label: t('settings.theme.system') },
              { value: 'light', label: t('settings.theme.light') },
              { value: 'dark', label: t('settings.theme.dark') },
            ]}
          />
        </Section>

        <Section id="prices" title={t('settings.prices')}>
          <Select<DiscogsCurrency>
            label={t('settings.marketCurrency')}
            value={settings.marketCurrency}
            onChange={(v) => void update('marketCurrency', v)}
            options={DISCOGS_CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
          <Select<string>
            label={t('settings.purchaseCurrency')}
            value={settings.purchaseCurrency}
            onChange={(v) => void update('purchaseCurrency', v)}
            options={PURCHASE_CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
        </Section>

        <DataSection />

        <Section id="install" title={t('settings.install')}>
          {installed ? (
            <p className="text-muted">{t('settings.install.installed')}</p>
          ) : (
            <Link to="/install" className="btn-secondary w-full">
              <AddSquareIcon size={20} /> {t('settings.install.open')}
            </Link>
          )}
        </Section>

        <ConnectionSection />

        <Section id="about" title={t('settings.about')}>
          <div>
            <Link
              to="/settings/privacy"
              className="-mx-2 flex min-h-12 items-center gap-3 rounded-xl px-2 font-medium hover:bg-surface-2"
            >
              <span className="flex-1">{t('settings.privacy')}</span>
              <ChevronRightIcon className="text-muted" />
            </Link>
            <button
              type="button"
              className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 text-left font-medium hover:bg-surface-2"
              onClick={() => void navigate('/welcome')}
            >
              <span className="flex-1">{t('settings.onboarding')}</span>
              <ChevronRightIcon className="text-muted" />
            </button>
          </div>
          <p className="text-sm text-muted">{t('settings.attribution.data')}</p>
          <p className="text-xs text-muted">{t('settings.attribution')}</p>
          <p className="text-xs text-muted">{t('settings.version', { version: __APP_VERSION__ })}</p>
        </Section>
      </div>
    </>
  )
}
