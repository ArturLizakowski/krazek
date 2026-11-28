import Dexie, { type EntityTable } from 'dexie'
import type { CollectionItem, ReleaseRecord, SettingRecord, WishlistItem } from './types'

export class KrazekDB extends Dexie {
  releases!: EntityTable<ReleaseRecord, 'discogsId'>
  collection!: EntityTable<CollectionItem, 'id'>
  wishlist!: EntityTable<WishlistItem, 'id'>
  settings!: EntityTable<SettingRecord, 'key'>

  constructor(name = 'krazek') {
    super(name)
    this.version(1).stores({
      releases: 'discogsId, artist, title, year, format, *barcodes',
      collection: 'id, discogsId, addedAt, importId',
      wishlist: 'id, &discogsId, addedAt',
      settings: 'key',
    })
  }
}

export const db = new KrazekDB()

/**
 * Ask the browser to keep IndexedDB data even under storage pressure.
 * Safari may still evict data of non-installed sites, hence the backup feature.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function isStoragePersisted(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persisted) return null
    return await navigator.storage.persisted()
  } catch {
    return null
  }
}
