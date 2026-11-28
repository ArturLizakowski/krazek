import type { Money } from '../../shared/apiTypes'
import type { Language } from '../i18n/translate'

const LOCALES: Record<Language, string> = { pl: 'pl-PL', en: 'en-GB' }

export function formatMoney(money: Money, lang: Language): string {
  try {
    return new Intl.NumberFormat(LOCALES[lang], { style: 'currency', currency: money.currency }).format(money.amount)
  } catch {
    return `${money.amount.toFixed(2)} ${money.currency}`
  }
}

export function formatDate(iso: string, lang: Language, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(LOCALES[lang], options).format(date)
}

/**
 * Parse a user-typed amount: "129,99", "129.99", "1 299,50", "1.299,50".
 * Returns undefined for empty input and null for invalid input.
 */
export function parseAmount(input: string): number | null | undefined {
  const compact = input.replace(/[\s  ]/g, '')
  if (!compact) return undefined
  const lastSep = Math.max(compact.lastIndexOf(','), compact.lastIndexOf('.'))
  let normalized = compact
  if (lastSep !== -1) {
    const decimals = compact.slice(lastSep + 1)
    const integer = compact.slice(0, lastSep).replace(/[.,]/g, '')
    // "1.299" or "1,299" with exactly 3 trailing digits and no other separator = thousands.
    normalized = decimals.length === 3 && !/[.,]/.test(compact.slice(0, lastSep)) ? `${integer}${decimals}` : `${integer}.${decimals}`
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Math.round(Number(normalized) * 100) / 100
}

/** Amount formatted for an input field ("129,99" in Polish). */
export function amountToInput(amount: number | undefined, lang: Language): string {
  if (amount === undefined) return ''
  const fixed = Number.isInteger(amount) ? String(amount) : amount.toFixed(2)
  return lang === 'pl' ? fixed.replace('.', ',') : fixed
}

/** Sum amounts per currency (in cents to avoid float drift). */
export function sumByCurrency(values: readonly (Money | undefined)[]): Money[] {
  const cents = new Map<string, number>()
  for (const value of values) {
    if (!value) continue
    cents.set(value.currency, (cents.get(value.currency) ?? 0) + Math.round(value.amount * 100))
  }
  return [...cents.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([currency, total]) => ({ currency, amount: total / 100 }))
}

export const PURCHASE_CURRENCIES = ['PLN', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'SEK', 'NOK', 'DKK', 'JPY', 'CAD', 'AUD']
