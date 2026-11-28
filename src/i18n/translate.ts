import { en } from './en'
import { pl, type MessageKey } from './pl'

export type Language = 'pl' | 'en'

export type { MessageKey }

/** Base keys of plural messages ("collection.count" for "collection.count.one" etc.). */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}.other` ? Base : never
}[MessageKey]

export type Vars = Record<string, string | number>

const dictionaries: Record<Language, Record<MessageKey, string>> = { pl, en }

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match))
}

export interface Translator {
  lang: Language
  t: (key: MessageKey, vars?: Vars) => string
  tp: (key: PluralKey, count: number, vars?: Vars) => string
}

export function createTranslator(lang: Language): Translator {
  const dict = dictionaries[lang]
  const rules = new Intl.PluralRules(lang)
  const t = (key: MessageKey, vars?: Vars) => interpolate(dict[key] ?? pl[key] ?? key, vars)
  const tp = (key: PluralKey, count: number, vars?: Vars) => {
    const category = rules.select(count)
    const candidate = `${key}.${category}` as MessageKey
    const message = candidate in dict ? dict[candidate] : dict[`${key}.other` as MessageKey]
    return interpolate(message, { count, ...vars })
  }
  return { lang, t, tp }
}

/** Resolve "system" to a supported language based on navigator.languages. */
export function detectLanguage(languages: readonly string[] = navigator.languages ?? [navigator.language]): Language {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0]
    if (base === 'pl') return 'pl'
    if (base === 'en') return 'en'
  }
  return 'en'
}
