import { describe, expect, it } from 'vitest'
import { isValidGtin } from '../../../shared/barcode'
import { FIXTURE_RELEASES } from './fixtures'
import { MockApiClient } from './mockClient'

const api = new MockApiClient({ latencyMs: 0 })

describe('MockApiClient', () => {
  it('has realistic fixtures with valid barcodes', () => {
    expect(FIXTURE_RELEASES.length).toBeGreaterThanOrEqual(12)
    for (const f of FIXTURE_RELEASES) {
      expect(f.title).not.toBe('')
      expect(f.barcodes.some(isValidGtin), `${f.artist} – ${f.title}`).toBe(true)
    }
  })

  it('finds a release by barcode, including UPC/EAN spelling variants', async () => {
    const byEan = await api.search({ barcode: '5902898173314' })
    expect(byEan.results.map((r) => r.title)).toEqual(['V8T'])
    // Mac Miller – Circles is stored as UPC-A 093624905592.
    const byPaddedUpc = await api.search({ barcode: '0093624905592' })
    expect(byPaddedUpc.results[0]?.artist).toBe('Mac Miller')
  })

  it('searches by artist ignoring case and diacritics', async () => {
    const result = await api.search({ artist: 'keke' })
    expect(result.results.map((r) => r.artist)).toContain('KęKę')
  })

  it('filters by format and paginates', async () => {
    const cds = await api.search({ q: 'a', format: 'cd' })
    expect(cds.results.every((r) => r.format === 'cd')).toBe(true)
    const all = await api.search({ q: 'a' })
    expect(all.results.length).toBeLessThanOrEqual(10)
    expect(all.pages).toBe(Math.ceil(all.total / 10))
  })

  it('rejects empty searches', async () => {
    await expect(api.search({})).rejects.toMatchObject({ code: 'bad_request' })
  })

  it('returns release details with market data in the requested currency', async () => {
    const release = await api.getRelease(24909491, { currency: 'USD' })
    expect(release.title).toBe('V8T')
    expect(release.tracklist.length).toBeGreaterThan(5)
    expect(release.coverUrl).toMatch(/^data:image\/svg\+xml/)
    expect(release.market?.currency).toBe('USD')
  })

  it('returns not_found for unknown releases', async () => {
    await expect(api.getRelease(1)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('identifies a cover deterministically and returns at most 5 candidates', async () => {
    const image = new Blob([new Uint8Array(1234)], { type: 'image/jpeg' })
    const first = await api.identify(image, 'vinyl')
    const second = await api.identify(image, 'vinyl')
    expect(first.identification.title).toBe(second.identification.title)
    expect(first.candidates.length).toBeGreaterThan(0)
    expect(first.candidates.length).toBeLessThanOrEqual(5)
    expect(first.candidates.every((c) => c.format === 'vinyl')).toBe(true)
  })

  it('finds nothing for cassettes (none in the sample data)', async () => {
    const result = await api.identify(new Blob(['x']), 'cassette')
    expect(result.candidates).toEqual([])
  })
})
