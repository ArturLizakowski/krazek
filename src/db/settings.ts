import type { DiscogsCurrency } from '../../shared/apiTypes'
import { uuid } from '../lib/id'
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
  /** API base URL override; empty = build-time VITE_API_URL or mock mode. */
  apiUrl: string
  onboardingDone: boolean
  installHintDismissed: boolean
  /** Random id sent as X-Device-Id for per-device rate limiting. */
  deviceId: string
  collectionView: 'grid' | 'list'
  /** Camera permission was granted before: start the scanner automatically. */
  cameraGranted: boolean
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'deviceId'> = {
  language: 'system',
  theme: 'system',
  marketCurrency: 'EUR',
  purchaseCurrency: 'PLN',
  apiUrl: '',
  onboardingDone: false,
  installHintDismissed: false,
  collectionView: 'grid',
  cameraGranted: false,
}

/** Keys included in JSON backups (device-specific keys are excluded). */
export const BACKUP_SETTING_KEYS = ['language', 'theme', 'marketCurrency', 'purchaseCurrency', 'collectionView'] as const

export async function loadSettings(): Promise<AppSettings> {
  const rows = await db.settings.toArray()
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<AppSettings>
  const settings: AppSettings = { ...DEFAULT_SETTINGS, deviceId: '', ...stored }
  if (!settings.deviceId) {
    settings.deviceId = uuid()
    await db.settings.put({ key: 'deviceId', value: settings.deviceId })
  }
  return settings
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
  await db.settings.put({ key, value })
}
