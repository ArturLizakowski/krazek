import { db } from '../db/db'
import { upsertRelease } from '../db/repo'
import { BACKUP_SETTING_KEYS } from '../db/settings'
import type { CollectionItem, ReleaseRecord, WishlistItem } from '../db/types'

export const BACKUP_SCHEMA_VERSION = 1

export interface BackupFile {
  app: 'krazek'
  schemaVersion: number
  exportedAt: string
  releases: ReleaseRecord[]
  collection: CollectionItem[]
  wishlist: WishlistItem[]
  settings: Record<string, unknown>
}

export class BackupFormatError extends Error {}

export async function createBackup(now = new Date()): Promise<BackupFile> {
  const [releases, collection, wishlist, settingRows] = await Promise.all([
    db.releases.toArray(),
    db.collection.toArray(),
    db.wishlist.toArray(),
    db.settings.bulkGet([...BACKUP_SETTING_KEYS]),
  ])
  const settings = Object.fromEntries(settingRows.filter((r) => r !== undefined).map((r) => [r.key, r.value]))
  return {
    app: 'krazek',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    releases,
    collection,
    wishlist,
    settings,
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Structural validation of an imported backup (throws BackupFormatError). */
export function parseBackup(text: string): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupFormatError('The file is not valid JSON')
  }
  if (!isObject(data) || data.app !== 'krazek') throw new BackupFormatError('This is not a Krążek backup')
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new BackupFormatError('Unsupported backup version')
  }
  const { releases, collection, wishlist } = data
  if (!Array.isArray(releases) || !Array.isArray(collection) || !Array.isArray(wishlist)) {
    throw new BackupFormatError('Missing data tables')
  }
  for (const r of releases) {
    if (!isObject(r) || typeof r.discogsId !== 'number' || typeof r.title !== 'string') {
      throw new BackupFormatError('Invalid release entry')
    }
  }
  for (const i of [...collection, ...wishlist]) {
    if (!isObject(i) || typeof i.id !== 'string' || typeof i.discogsId !== 'number') {
      throw new BackupFormatError('Invalid item entry')
    }
  }
  return {
    app: 'krazek',
    schemaVersion: data.schemaVersion,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    releases: releases.map((r) => ({ genres: [], styles: [], barcodes: [], tracklist: [], labels: [], ...r })) as ReleaseRecord[],
    collection: collection.map((i) => ({ notes: '', source: 'import', ...i })) as CollectionItem[],
    wishlist: wishlist.map((i) => ({ notes: '', ...i })) as WishlistItem[],
    settings: isObject(data.settings) ? data.settings : {},
  }
}

export interface RestoreResult {
  collection: number
  wishlist: number
}

/** Restore a backup: "merge" keeps current data, "replace" wipes it first. */
export async function restoreBackup(backup: BackupFile, mode: 'merge' | 'replace'): Promise<RestoreResult> {
  return db.transaction('rw', db.releases, db.collection, db.wishlist, db.settings, async () => {
    if (mode === 'replace') {
      await Promise.all([db.releases.clear(), db.collection.clear(), db.wishlist.clear()])
    }
    for (const release of backup.releases) await upsertRelease(release)
    await db.collection.bulkPut(backup.collection)

    // wishlist.discogsId is unique: skip releases already wished for.
    const wished = new Set((await db.wishlist.toArray()).map((w) => w.discogsId))
    const wishlist = backup.wishlist.filter((w) => !wished.has(w.discogsId))
    await db.wishlist.bulkPut(wishlist)

    const settings = Object.entries(backup.settings).filter(([key]) =>
      (BACKUP_SETTING_KEYS as readonly string[]).includes(key),
    )
    await db.settings.bulkPut(settings.map(([key, value]) => ({ key, value })))
    return { collection: backup.collection.length, wishlist: wishlist.length }
  })
}
