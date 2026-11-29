// Realistic Discogs API payloads for unit tests (not bundled in the app).
import type { DiscogsRelease, DiscogsSearchResponse, DiscogsSearchResult } from './types'

export const searchHit = (overrides: Partial<DiscogsSearchResult> = {}): DiscogsSearchResult => ({
  id: 24909491,
  type: 'release',
  title: 'Kali (15) - V8T',
  year: '2022',
  country: 'Poland',
  format: ['Vinyl', 'LP', 'Album'],
  label: ['Ganja Mafia Label'],
  catno: 'GML014LP',
  barcode: ['5 902898 173314', '5902898173314'],
  thumb: 'https://i.discogs.com/thumb.jpg',
  cover_image: 'https://i.discogs.com/cover.jpg',
  ...overrides,
})

export const searchResponse = (results: DiscogsSearchResult[]): DiscogsSearchResponse => ({
  pagination: { page: 1, pages: results.length ? 1 : 0, per_page: 20, items: results.length },
  results,
})

export const rawRelease: DiscogsRelease = {
  id: 24909491,
  title: 'V8T',
  artists: [{ name: 'Kali (15)', anv: '', join: '' }],
  labels: [{ name: 'Ganja Mafia Label', catno: 'GML014LP' }],
  formats: [{ name: 'Vinyl', qty: '2', descriptions: ['LP', 'Album'], text: 'Red' }],
  year: 2022,
  released: '2022-05-13',
  country: 'Poland',
  genres: ['Hip Hop'],
  styles: ['Conscious'],
  tracklist: [
    { position: '', type_: 'heading', title: 'LP 1', duration: '' },
    { position: 'A1', type_: 'track', title: 'Intro', duration: '1:52' },
  ],
  identifiers: [
    { type: 'Barcode', value: '5 902898 173314' },
    { type: 'Matrix / Runout', value: 'V12345 A1' },
  ],
  images: [
    { type: 'secondary', uri: 'https://i.discogs.com/back.jpg', uri150: 'https://i.discogs.com/back150.jpg' },
    { type: 'primary', uri: 'https://i.discogs.com/front.jpg', uri150: 'https://i.discogs.com/front150.jpg' },
  ],
  lowest_price: 31.499,
  num_for_sale: 7,
  uri: 'https://www.discogs.com/release/24909491-Kali-V8T',
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}
