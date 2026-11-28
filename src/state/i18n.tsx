import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { createTranslator, detectLanguage, type Language, type Translator } from '../i18n/translate'
import { useSettings } from './settings'

const I18nContext = createContext<Translator | null>(null)

export function I18nProvider({ children, language }: { children: ReactNode; language?: Language }) {
  const translator = useMemo(() => createTranslator(language ?? 'pl'), [language])
  useEffect(() => {
    document.documentElement.lang = translator.lang
  }, [translator.lang])
  return <I18nContext.Provider value={translator}>{children}</I18nContext.Provider>
}

/** I18n provider driven by the stored language setting. */
export function SettingsI18nProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const language = settings.language === 'system' ? detectLanguage() : settings.language
  return <I18nProvider language={language}>{children}</I18nProvider>
}

export function useT(): Translator {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useT must be used inside I18nProvider')
  return ctx
}
