import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  addToCollection,
  addToWishlist,
  deleteCollectionItem,
  findReleasesByBarcode,
  getCollectionEntries,
  getOwnedCounts,
  releaseFromSummary,
  removeFromWishlist,
  updateCollectionItem,
  upsertRelease,
} from './repo'
import type { ReleaseRecord } from './types'

const summary = releaseFromSummary({
  discogsId: 32422314,
  artist: 'Solar',
  title: 'Pokój Zero',
  year: 2024,
  country: 'Poland',
  label: 'SBM Label',
  catalogNumber: 'SBM016V',
  format: 'vinyl',
  barcodes: ['2010000033517'],
})

const full: ReleaseRecord = {
  ...summary,
  artistCredit: 'Solar (21)',
  genres: ['Hip Hop'],
  tracklist: [{ position: 'A1', title: '10513', type: 'track' }],
  coverUrl: 'https://i.discogs.com/cover.jpg',
  fetchedAt: '2026-11-28T10:00:00.000Z',
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repository', () => {
  it('adds copies and joins them with releases', async () => {
    await addToCollection(summary, { mediaCondition: 'NM', notes: 'first' }, 'barcode')
    await addToCollection(summary, { purchasePrice: { amount: 120, currency: 'PLN' } }, 'barcode')
    const entries = await getCollectionEntries()
    expect(entries).toHaveLength(2)
    expect(entries.every((e) => e.release?.title === 'Pokój Zero')).toBe(true)
    expect((await getOwnedCounts()).get(32422314)).toBe(2)
    expect(await db.releases.count()).toBe(1)
  })

  it('never downgrades a full release with a partial one', async () => {
    await upsertRelease(full)
    await upsertRelease({ ...summary, title: 'Changed', coverUrl: undefined })
    const stored = await db.releases.get(32422314)
    expect(stored?.title).toBe('Pokój Zero')
    expect(stored?.tracklist).toHaveLength(1)
  })

  it('upgrades a partial release with full details', async () => {
    await upsertRelease(summary)
    await upsertRelease(full)
    const stored = await db.releases.get(32422314)
    expect(stored?.artistCredit).toBe('Solar (21)')
    expect(stored?.fetchedAt).toBeDefined()
  })

  it('updates and clears optional fields', async () => {
    const item = await addToCollection(summary, { mediaCondition: 'VG', shelf: '2' }, 'search')
    await updateCollectionItem(item.id, { mediaCondition: 'VG+', shelf: undefined })
    const stored = await db.collection.get(item.id)
    expect(stored?.mediaCondition).toBe('VG+')
    expect(stored).not.toHaveProperty('shelf')
  })

  it('prunes the release when the last reference is removed', async () => {
    const item = await addToCollection(summary, {}, 'barcode')
    await addToWishlist(summary)
    await deleteCollectionItem(item.id)
    expect(await db.releases.count()).toBe(1) // still on the wishlist
    await removeFromWishlist(summary.discogsId)
    expect(await db.releases.count()).toBe(0)
  })

  it('removes the wishlist entry when a wished release is bought', async () => {
    await addToWishlist(summary)
    await addToCollection(summary, {}, 'wishlist')
    expect(await db.wishlist.count()).toBe(0)
    expect(await db.collection.count()).toBe(1)
  })

  it('finds releases by any barcode spelling', async () => {
    await upsertRelease({ ...summary, discogsId: 1, barcodes: ['036000291452'] })
    expect(await findReleasesByBarcode('0036000291452')).toHaveLength(1)
    expect(await findReleasesByBarcode('036000291452')).toHaveLength(1)
    expect(await findReleasesByBarcode('5901234123457')).toHaveLength(0)
  })
})
