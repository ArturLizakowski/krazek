import { describe, expect, it } from 'vitest'
import {
  artistCredit,
  cleanArtistName,
  detailsFromRelease,
  formatDetails,
  mapFormat,
  splitSearchTitle,
  summaryFromSearch,
} from './normalize'
import { rawRelease, searchHit } from './testFixtures'

describe('normalize', () => {
  it('maps Discogs formats', () => {
    expect(mapFormat(['Vinyl', 'LP'])).toBe('vinyl')
    expect(mapFormat(['CD', 'Album'])).toBe('cd')
    expect(mapFormat(['Cassette'])).toBe('cassette')
    expect(mapFormat(['File', 'MP3'])).toBe('other')
    expect(mapFormat(undefined)).toBe('other')
  })

  it('cleans artist names and builds credits', () => {
    expect(cleanArtistName('Solar (21)')).toBe('Solar')
    expect(cleanArtistName('Peja*')).toBe('Peja')
    expect(
      artistCredit([
        { name: 'Mielzky', join: ',' },
        { name: 'Dwa Sławy', join: ',' },
        { name: 'Pers (3)', join: '&' },
        { name: 'Returners', join: '' },
      ]),
    ).toBe('Mielzky, Dwa Sławy, Pers (3) & Returners')
  })

  it('splits search titles on the first " - "', () => {
    expect(splitSearchTitle('Kali (15) - V8T')).toEqual({ artist: 'Kali (15)', title: 'V8T' })
    expect(splitSearchTitle('Jay-Z - The Blueprint - Remastered')).toEqual({
      artist: 'Jay-Z',
      title: 'The Blueprint - Remastered',
    })
    expect(splitSearchTitle('Untitled')).toEqual({ artist: '', title: 'Untitled' })
  })

  it('maps a search hit to a summary', () => {
    expect(summaryFromSearch(searchHit())).toEqual({
      discogsId: 24909491,
      artist: 'Kali',
      title: 'V8T',
      year: 2022,
      country: 'Poland',
      label: 'Ganja Mafia Label',
      catalogNumber: 'GML014LP',
      format: 'vinyl',
      formatDetails: 'Vinyl, LP, Album',
      thumbUrl: 'https://i.discogs.com/thumb.jpg',
      coverUrl: 'https://i.discogs.com/cover.jpg',
      barcodes: ['5902898173314'],
    })
    expect(summaryFromSearch(searchHit({ catno: 'none', year: undefined })).catalogNumber).toBeUndefined()
  })

  it('describes formats with quantities', () => {
    expect(formatDetails(rawRelease.formats)).toBe('2×Vinyl, LP, Album, Red')
  })

  it('maps a full release', () => {
    const details = detailsFromRelease(rawRelease, 'EUR', new Date('2026-11-28T12:00:00Z'))
    expect(details).toMatchObject({
      discogsId: 24909491,
      artist: 'Kali',
      artistCredit: 'Kali (15)',
      title: 'V8T',
      year: 2022,
      country: 'Poland',
      labels: [{ name: 'Ganja Mafia Label', catalogNumber: 'GML014LP' }],
      format: 'vinyl',
      genres: ['Hip Hop'],
      styles: ['Conscious'],
      barcodes: ['5902898173314'],
      coverUrl: 'https://i.discogs.com/front.jpg',
      thumbUrl: 'https://i.discogs.com/front150.jpg',
      discogsUrl: 'https://www.discogs.com/release/24909491-Kali-V8T',
      market: { currency: 'EUR', numForSale: 7, lowestPrice: { amount: 31.5, currency: 'EUR' } },
      fetchedAt: '2026-11-28T12:00:00.000Z',
    })
    expect(details.tracklist).toEqual([
      { position: '', title: 'LP 1', type: 'heading' },
      { position: 'A1', title: 'Intro', duration: '1:52', type: 'track' },
    ])
  })

  it('handles releases without market data or images', () => {
    const details = detailsFromRelease({ id: 1, title: 'X', lowest_price: null, num_for_sale: 0 }, 'USD')
    expect(details.market).toEqual({ currency: 'USD', numForSale: 0 })
    expect(details.coverUrl).toBeUndefined()
    expect(details.discogsUrl).toBe('https://www.discogs.com/release/1')
  })
})
