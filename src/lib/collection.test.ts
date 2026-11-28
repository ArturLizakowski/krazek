import { describe, expect, it } from 'vitest'
import type { CollectionEntry, ReleaseRecord } from '../db/types'
import { activeFilterCount, facets, filterEntries, sortEntries, summarize } from './collection'

function entry(
  id: string,
  release: Partial<ReleaseRecord>,
  item: Partial<CollectionEntry['item']> = {},
): CollectionEntry {
  const discogsId = release.discogsId ?? Number(id.replace(/\D/g, '') || 1)
  return {
    item: { id, discogsId, notes: '', source: 'import', addedAt: '2026-01-01T00:00:00Z', updatedAt: '', ...item },
    release: {
      discogsId,
      artist: '',
      artistCredit: '',
      title: '',
      labels: [],
      format: 'vinyl',
      genres: [],
      styles: [],
      barcodes: [],
      tracklist: [],
      discogsUrl: '',
      ...release,
    },
  }
}

const entries = [
  entry('a1', { discogsId: 11, artist: 'Solar', title: 'Pokój Zero', year: 2024, genres: ['Hip Hop'] }, {
    purchasePrice: { amount: 120, currency: 'PLN' },
    shelf: '1',
    shelfPosition: 3,
    addedAt: '2026-07-10T12:00:03Z',
  }),
  entry('a2', { discogsId: 12, artist: 'Enya', title: 'May It Be', year: 2021, genres: ['Electronic'], market: { currency: 'EUR', lowestPrice: { amount: 30, currency: 'EUR' }, fetchedAt: '' } }, {
    mediaCondition: 'NM',
    purchasePrice: { amount: 90, currency: 'PLN' },
    shelf: '3',
    addedAt: '2026-08-01T00:00:00Z',
  }),
  entry('a3', { discogsId: 13, artist: 'Kartky', title: 'Necronomicon', year: 2021, format: 'cd', labels: [{ name: 'OU7SIDE', catalogNumber: 'OU7004' }] }, {
    notes: 'autograf',
    addedAt: '2026-06-01T00:00:00Z',
  }),
  entry('a4', { discogsId: 1, artist: 'Ąbel', title: 'Zet', market: { currency: 'EUR', lowestPrice: { amount: 12.25, currency: 'EUR' }, fetchedAt: '' } }, {
    shelf: '1',
    shelfPosition: 1,
  }),
]

describe('collection helpers', () => {
  it('searches across artist, title, label, catalogue number and notes', () => {
    expect(filterEntries(entries, 'pokoj', {}).map((e) => e.item.id)).toEqual(['a1'])
    expect(filterEntries(entries, 'ou7004', {}).map((e) => e.item.id)).toEqual(['a3'])
    expect(filterEntries(entries, 'AUTOGRAF', {}).map((e) => e.item.id)).toEqual(['a3'])
    expect(filterEntries(entries, '', {})).toHaveLength(4)
  })

  it('filters by format, condition, genre and shelf', () => {
    expect(filterEntries(entries, '', { format: 'cd' }).map((e) => e.item.id)).toEqual(['a3'])
    expect(filterEntries(entries, '', { condition: 'NM' }).map((e) => e.item.id)).toEqual(['a2'])
    expect(filterEntries(entries, '', { condition: 'none' })).toHaveLength(3)
    expect(filterEntries(entries, '', { genre: 'Hip Hop' }).map((e) => e.item.id)).toEqual(['a1'])
    expect(filterEntries(entries, '', { shelf: '1' })).toHaveLength(2)
    expect(filterEntries(entries, '', { shelf: 'none' }).map((e) => e.item.id)).toEqual(['a3'])
    expect(activeFilterCount({ format: 'cd', shelf: '1' })).toBe(2)
  })

  it('sorts in several ways', () => {
    const ids = (sort: Parameters<typeof sortEntries>[1]) => sortEntries(entries, sort).map((e) => e.item.id)
    expect(ids('added')).toEqual(['a2', 'a1', 'a3', 'a4'])
    expect(ids('artist')).toEqual(['a4', 'a2', 'a3', 'a1']) // Ąbel sorts with A in Polish
    expect(ids('yearDesc')[0]).toBe('a1')
    expect(ids('priceDesc').slice(0, 2)).toEqual(['a1', 'a2'])
    expect(ids('valueDesc').slice(0, 2)).toEqual(['a2', 'a4'])
    expect(ids('shelf')).toEqual(['a4', 'a1', 'a2', 'a3'])
  })

  it('summarises purchase and market value per currency', () => {
    expect(summarize(entries)).toEqual({
      items: 4,
      releases: 4,
      purchase: [{ currency: 'PLN', amount: 210 }],
      market: [{ currency: 'EUR', amount: 42.25 }],
      marketKnown: 2,
    })
  })

  it('lists facets present in the collection', () => {
    const f = facets(entries)
    expect(f.formats.sort()).toEqual(['cd', 'vinyl'])
    expect(f.shelves).toEqual(['1', '3'])
    expect(f.conditions).toEqual(['NM'])
    expect(f.ungraded).toBe(true)
    expect(f.noShelf).toBe(true)
  })
})
