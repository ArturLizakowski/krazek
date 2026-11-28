import { ScreenHeader } from '../components/ScreenHeader'
import { ConnectionSection } from '../components/settings/ConnectionSection'
import type { LanguageSetting, ThemeSetting } from '../db/settings'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'

export function SettingsPage() {
  const { t } = useT()
  const { settings, update } = useSettings()
  return (
    <>
      <ScreenHeader title={t('settings.title')} large />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <section className="card space-y-4 p-4">
          <h2 className="font-semibold">{t('settings.appearance')}</h2>
          <label className="block">
            <span className="field-label">{t('settings.language')}</span>
            <select
              className="input"
              value={settings.language}
              onChange={(e) => void update('language', e.target.value as LanguageSetting)}
            >
              <option value="system">{t('settings.language.system')}</option>
              <option value="pl">Polski</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="block">
            <span className="field-label">{t('settings.theme')}</span>
            <select
              className="input"
              value={settings.theme}
              onChange={(e) => void update('theme', e.target.value as ThemeSetting)}
            >
              <option value="system">{t('settings.theme.system')}</option>
              <option value="light">{t('settings.theme.light')}</option>
              <option value="dark">{t('settings.theme.dark')}</option>
            </select>
          </label>
        </section>
        <ConnectionSection />
      </div>
    </>
  )
}
