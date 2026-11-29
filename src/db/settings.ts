import type { DiscogsCurrency } from '../../shared/apiTypes'
import { db } from './db'

export type LanguageSetting = 'system' | 'pl' | 'en'
export type ThemeSetting = 'system' | 'light' | 'dark'

export interface AppSettings {
  language: LanguageSetting
  theme: ThemeSetting
  /** Currency for Discogs market data. */
  marketCurrency: DiscogsCurrency
  /** Default currency for purchase prices. */
  purchaseCurrency: string
  /**
   * Discogs personal access token. Kept only in this browser (IndexedDB), never in backups.
   * Empty = demo mode with sample data.
   */
  discogsToken: string
  /** Optional Anthropic API key for cover recognition. Kept only in this browser, never in backups. */
  anthropicKey: string
  onboardingDone: boolean
  installHintDismissed: boolean
  collectionView: 'grid' | 'list'
  /** Camera permission was granted before: start the scanner automatically. */
  cameraGranted: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'system',
  theme: 'system',
  marketCurrency: 'EUR',
  purchaseCurrency: 'PLN',
  discogsToken: '',
  anthropicKey: '',
  onboardingDone: false,
  installHintDismissed: false,
  collectionView: 'grid',
  cameraGranted: false,
}

/** Keys included in JSON backups (secrets and device-specific keys are excluded). */
export const BACKUP_SETTING_KEYS = ['language', 'theme', 'marketCurrency', 'purchaseCurrency', 'collectionView'] as const

/** Settings from the time the app had its own server (API address, device id for rate limits). */
const LEGACY_KEYS: readonly string[] = ['apiUrl', 'deviceId']

export async function loadSettings(): Promise<AppSettings> {
  const rows = await db.settings.toArray()
  const legacy = rows.filter((r) => LEGACY_KEYS.includes(r.key)).map((r) => r.key)
  if (legacy.length > 0) await db.settings.bulkDelete(legacy)
  const stored = Object.fromEntries(
    rows.filter((r) => !LEGACY_KEYS.includes(r.key)).map((r) => [r.key, r.value]),
  ) as Partial<AppSettings>
  return { ...DEFAULT_SETTINGS, ...stored }
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
  await db.settings.put({ key, value })
}
