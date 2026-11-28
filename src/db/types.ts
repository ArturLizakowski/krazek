import type { Label, MarketData, MediaFormat, Money, Track } from '../../shared/apiTypes'

/** Goldmine grading scale (media and sleeve). */
export const GRADES = ['M', 'NM', 'VG+', 'VG', 'G+', 'G', 'F', 'P'] as const
export type Grade = (typeof GRADES)[number]

/** Sleeve grades: Goldmine plus two non-graded states. */
export const SLEEVE_GRADES = [...GRADES, 'generic', 'no-cover'] as const
export type SleeveGrade = (typeof SLEEVE_GRADES)[number]

export type ItemSource = 'barcode' | 'cover' | 'search' | 'import' | 'wishlist'

/**
 * Release metadata cached from Discogs (or partially from a CSV import).
 * Primary key: discogsId. Shared by collection items and wishlist entries.
 */
export interface ReleaseRecord {
  discogsId: number
  artist: string
  artistCredit: string
  title: string
  year?: number
  country?: string
  labels: Label[]
  format: MediaFormat
  formatDetails?: string
  genres: string[]
  styles: string[]
  /** Digits only. Indexed (multiEntry) for local barcode matching. */
  barcodes: string[]
  tracklist: Track[]
  coverUrl?: string
  thumbUrl?: string
  discogsUrl: string
  market?: MarketData & { fetchedAt: string }
  /** When full details were last fetched. Undefined = partial record (search hit / CSV import). */
  fetchedAt?: string
}

/** One physical copy the user owns. */
export interface CollectionItem {
  id: string
  discogsId: number
  mediaCondition?: Grade
  sleeveCondition?: SleeveGrade
  purchasePrice?: Money
  /** yyyy-mm-dd */
  purchaseDate?: string
  notes: string
  shelf?: string
  shelfPosition?: number
  color?: string
  source: ItemSource
  /** Row id from an imported CSV; makes re-imports idempotent. */
  importId?: string
  addedAt: string
  updatedAt: string
}

export interface WishlistItem {
  id: string
  discogsId: number
  notes: string
  maxPrice?: Money
  addedAt: string
}

export interface SettingRecord {
  key: string
  value: unknown
}

/** Collection item joined with its release (for lists, filters and exports). */
export interface CollectionEntry {
  item: CollectionItem
  release: ReleaseRecord | undefined
}

export interface WishlistEntry {
  item: WishlistItem
  release: ReleaseRecord | undefined
}
