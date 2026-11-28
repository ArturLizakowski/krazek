import { barcodeVariants } from '../../shared/barcode'
import type { ReleaseDetails, ReleaseSummary } from '../../shared/apiTypes'
import { nowIso, uuid } from '../lib/id'
import { db } from './db'
import type {
  CollectionEntry,
  CollectionItem,
  ItemSource,
  ReleaseRecord,
  WishlistEntry,
  WishlistItem,
} from './types'

export function discogsReleaseUrl(discogsId: number): string {
  return `https://www.discogs.com/release/${discogsId}`
}

/** Partial release record built from a search hit. */
export function releaseFromSummary(s: ReleaseSummary): ReleaseRecord {
  return {
    discogsId: s.discogsId,
    artist: s.artist,
    artistCredit: s.artist,
    title: s.title,
    year: s.year,
    country: s.country,
    labels: s.label ? [{ name: s.label, catalogNumber: s.catalogNumber }] : [],
    format: s.format,
    formatDetails: s.formatDetails,
    genres: [],
    styles: [],
    barcodes: s.barcodes,
    tracklist: [],
    coverUrl: s.coverUrl,
    thumbUrl: s.thumbUrl,
    discogsUrl: discogsReleaseUrl(s.discogsId),
  }
}

/** Full release record built from /release/:id. */
export function releaseFromDetails(d: ReleaseDetails): ReleaseRecord {
  return {
    discogsId: d.discogsId,
    artist: d.artist,
    artistCredit: d.artistCredit,
    title: d.title,
    year: d.year,
    country: d.country,
    labels: d.labels,
    format: d.format,
    formatDetails: d.formatDetails,
    genres: d.genres,
    styles: d.styles,
    barcodes: d.barcodes,
    tracklist: d.tracklist,
    coverUrl: d.coverUrl,
    thumbUrl: d.thumbUrl,
    discogsUrl: d.discogsUrl,
    market: d.market ? { ...d.market, fetchedAt: d.fetchedAt } : undefined,
    fetchedAt: d.fetchedAt,
  }
}

function definedEntries<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>
}

/**
 * Insert or merge a release. A partial record never overwrites data of a full one,
 * but it may fill gaps (e.g. a cover URL the full record lacks).
 */
export async function upsertRelease(incoming: ReleaseRecord): Promise<ReleaseRecord> {
  return db.transaction('rw', db.releases, async () => {
    const existing = await db.releases.get(incoming.discogsId)
    let merged: ReleaseRecord
    if (!existing) {
      merged = incoming
    } else if (incoming.fetchedAt || !existing.fetchedAt) {
      merged = { ...existing, ...definedEntries(incoming) } as ReleaseRecord
      if (incoming.barcodes.length === 0) merged.barcodes = existing.barcodes
      if (incoming.genres.length === 0) merged.genres = existing.genres
      if (incoming.tracklist.length === 0) merged.tracklist = existing.tracklist
    } else {
      merged = {
        ...existing,
        coverUrl: existing.coverUrl ?? incoming.coverUrl,
        thumbUrl: existing.thumbUrl ?? incoming.thumbUrl,
      }
    }
    await db.releases.put(merged)
    return merged
  })
}

export type CollectionItemInput = Partial<
  Omit<CollectionItem, 'id' | 'discogsId' | 'addedAt' | 'updatedAt' | 'source'>
>

export async function addToCollection(
  release: ReleaseRecord,
  input: CollectionItemInput,
  source: ItemSource,
): Promise<CollectionItem> {
  const now = nowIso()
  const item: CollectionItem = {
    id: uuid(),
    discogsId: release.discogsId,
    notes: '',
    ...definedEntries(input),
    source,
    addedAt: now,
    updatedAt: now,
  }
  await db.transaction('rw', db.releases, db.collection, db.wishlist, async () => {
    await upsertRelease(release)
    await db.collection.add(item)
    // Buying something from the wishlist removes it from the wishlist.
    if (source === 'wishlist') await db.wishlist.where('discogsId').equals(release.discogsId).delete()
  })
  return item
}

export async function updateCollectionItem(id: string, patch: CollectionItemInput): Promise<void> {
  const existing = await db.collection.get(id)
  if (!existing) throw new Error(`Collection item ${id} not found`)
  const next: CollectionItem = { ...existing, ...patch, updatedAt: nowIso() }
  // Explicitly cleared optional fields arrive as undefined: drop them.
  for (const key of Object.keys(patch) as (keyof CollectionItemInput)[]) {
    if (patch[key] === undefined) delete next[key]
  }
  await db.collection.put(next)
}

/** Remove a cached release that nothing references any more. */
async function pruneRelease(discogsId: number): Promise<void> {
  const [copies, wished] = await Promise.all([
    db.collection.where('discogsId').equals(discogsId).count(),
    db.wishlist.where('discogsId').equals(discogsId).count(),
  ])
  if (copies === 0 && wished === 0) await db.releases.delete(discogsId)
}

export async function deleteCollectionItem(id: string): Promise<void> {
  await db.transaction('rw', db.releases, db.collection, db.wishlist, async () => {
    const item = await db.collection.get(id)
    if (!item) return
    await db.collection.delete(id)
    await pruneRelease(item.discogsId)
  })
}

export async function addToWishlist(release: ReleaseRecord, notes = ''): Promise<WishlistItem> {
  return db.transaction('rw', db.releases, db.wishlist, async () => {
    await upsertRelease(release)
    const existing = await db.wishlist.where('discogsId').equals(release.discogsId).first()
    if (existing) return existing
    const item: WishlistItem = { id: uuid(), discogsId: release.discogsId, notes, addedAt: nowIso() }
    await db.wishlist.add(item)
    return item
  })
}

export async function updateWishlistItem(id: string, patch: Partial<Pick<WishlistItem, 'notes' | 'maxPrice'>>) {
  const existing = await db.wishlist.get(id)
  if (!existing) throw new Error(`Wishlist item ${id} not found`)
  await db.wishlist.put({ ...existing, ...patch })
}

export async function removeFromWishlist(discogsId: number): Promise<void> {
  await db.transaction('rw', db.releases, db.collection, db.wishlist, async () => {
    await db.wishlist.where('discogsId').equals(discogsId).delete()
    await pruneRelease(discogsId)
  })
}

async function releasesById(ids: number[]): Promise<Map<number, ReleaseRecord>> {
  const unique = [...new Set(ids)]
  const releases = await db.releases.bulkGet(unique)
  const map = new Map<number, ReleaseRecord>()
  releases.forEach((r) => r && map.set(r.discogsId, r))
  return map
}

export async function getCollectionEntries(): Promise<CollectionEntry[]> {
  const items = await db.collection.toArray()
  const map = await releasesById(items.map((i) => i.discogsId))
  return items.map((item) => ({ item, release: map.get(item.discogsId) }))
}

export async function getWishlistEntries(): Promise<WishlistEntry[]> {
  const items = await db.wishlist.orderBy('addedAt').reverse().toArray()
  const map = await releasesById(items.map((i) => i.discogsId))
  return items.map((item) => ({ item, release: map.get(item.discogsId) }))
}

/** Releases in the local database matching any spelling of the barcode. */
export async function findReleasesByBarcode(code: string): Promise<ReleaseRecord[]> {
  const variants = barcodeVariants(code)
  if (variants.length === 0) return []
  return db.releases.where('barcodes').anyOf(variants).distinct().toArray()
}

/** Owned copies per discogsId, for "already in collection" badges. */
export async function getOwnedCounts(): Promise<Map<number, number>> {
  const counts = new Map<number, number>()
  await db.collection.each((item) => counts.set(item.discogsId, (counts.get(item.discogsId) ?? 0) + 1))
  return counts
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.releases, db.collection, db.wishlist, async () => {
    await Promise.all([db.releases.clear(), db.collection.clear(), db.wishlist.clear()])
  })
}
