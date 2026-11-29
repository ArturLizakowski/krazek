import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { addToCollection, addToWishlist, getCollectionEntries, releaseFromSummary } from '../db/repo'
import { createBackup, parseBackup, restoreBackup } from './backup'
import { parseCsv, toCsv } from './csv'
import { collectionToCsv, CsvFormatError, detectCsvKind, importCollectionCsv, parseTracklist } from './csvCollection'
import { splitGenres } from './genres'
import fixture from '../test/fixtures/collection-export.csv?raw'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('csv', () => {
  it('parses quoted fields with newlines, escaped quotes, CRLF and BOM', () => {
    const rows = parseCsv('﻿a,b\r\n"x\ny","He said ""hi"""\r\n\r\n1,2')
    expect(rows).toEqual([
      ['a', 'b'],
      ['x\ny', 'He said "hi"'],
      ['1', '2'],
    ])
  })

  it('detects semicolon-separated files', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('round-trips through toCsv', () => {
    const csv = toCsv(['name', 'note'], [['Vinyl 12"', 'a, b\nc'], ['x', undefined]])
    expect(parseCsv(csv)).toEqual([
      ['name', 'note'],
      ['Vinyl 12"', 'a, b\nc'],
      ['x', ''],
    ])
  })

  it('splits Discogs genres that contain commas', () => {
    expect(splitGenres('Electronic, Folk, World, & Country, Stage & Screen')).toEqual([
      'Electronic',
      'Folk, World, & Country',
      'Stage & Screen',
    ])
    expect(splitGenres('Hip Hop, Funk / Soul')).toEqual(['Hip Hop', 'Funk / Soul'])
    expect(splitGenres('')).toEqual([])
  })

  it('parses tracklists with headings and durations', () => {
    expect(parseTracklist('LP 1\nA1. Intro\n2. Savage (3:14)')).toEqual([
      { position: '', title: 'LP 1', type: 'heading' },
      { position: 'A1', title: 'Intro', type: 'track' },
      { position: '2', title: 'Savage', duration: '3:14', type: 'track' },
    ])
  })
})

describe('collection CSV import/export', () => {
  it('detects supported formats', () => {
    expect(detectCsvKind(['No', 'DiscogsReleaseId', 'AlbumTitle'])).toBe('collection-export')
    expect(detectCsvKind(['ItemId', 'DiscogsReleaseId'])).toBe('krazek')
    expect(detectCsvKind(['Catalog#', 'release_id'])).toBe('discogs')
    expect(detectCsvKind(['foo'])).toBeNull()
  })

  it('imports the "Collection Export" file from another app', async () => {
    const result = await importCollectionCsv(fixture)
    expect(result).toMatchObject({ kind: 'collection-export', added: 7, skipped: 0, errors: [] })
    expect(await db.releases.count()).toBe(6) // two copies of PRO8L3M – Fight Club

    const entries = await getCollectionEntries()
    const solar = entries.find((e) => e.release?.title === 'Pokój Zero')!
    expect(solar.release).toMatchObject({
      artist: 'Solar',
      artistCredit: 'Solar (21)',
      year: 2024,
      format: 'vinyl',
      labels: [{ name: 'SBM Label', catalogNumber: 'SBM016V' }],
      barcodes: ['2010000033517'],
    })
    expect(solar.release?.tracklist.length).toBeGreaterThan(20)
    expect(solar.release?.fetchedAt).toBeUndefined()
    expect(solar.item).toMatchObject({ purchasePrice: { amount: 120, currency: 'PLN' }, shelf: '1', source: 'import' })

    const enya = entries.find((e) => e.release?.artist === 'Enya')!
    expect(enya.release?.genres).toEqual(['Electronic', 'Folk, World, & Country', 'Stage & Screen'])
    const taco = entries.find((e) => e.release?.title === 'Szprycer')!
    expect(taco.item.color).toBe('Pink')
    expect(taco.release?.labels[0]?.catalogNumber).toBeUndefined() // "none"
    const cd = entries.find((e) => e.release?.title === 'Necronomicon')!
    expect(cd.release?.format).toBe('cd')
    expect(entries.some((e) => e.item.shelf === undefined)).toBe(true)
  })

  it('does not duplicate items when the same file is imported again', async () => {
    await importCollectionCsv(fixture)
    const again = await importCollectionCsv(fixture)
    expect(again).toMatchObject({ added: 0, skipped: 7 })
    expect(await db.collection.count()).toBe(7)
  })

  it('round-trips through its own CSV export', async () => {
    await importCollectionCsv(fixture)
    const csv = collectionToCsv(await getCollectionEntries())
    await db.collection.clear()
    const result = await importCollectionCsv(csv)
    expect(result).toMatchObject({ kind: 'krazek', added: 7 })
    const entries = await getCollectionEntries()
    expect(entries.find((e) => e.release?.artist === 'Enya')?.release?.genres).toContain('Folk, World, & Country')
  })

  it('reports bad rows and rejects unknown files', async () => {
    const result = await importCollectionCsv('DiscogsReleaseId,AlbumTitle\nabc,X\n123,')
    expect(result.added).toBe(0)
    expect(result.errors.map((e) => e.row)).toEqual([2, 3])
    await expect(importCollectionCsv('foo,bar\n1,2')).rejects.toBeInstanceOf(CsvFormatError)
  })

  it('imports a Discogs collection export with conditions', async () => {
    const csv =
      'Catalog#,Artist,Title,Label,Format,Rating,Released,release_id,CollectionFolder,Date Added,Collection Media Condition,Collection Sleeve Condition,Collection Notes\n' +
      'AR-W107,O.S.T.R.,HAOS,Asfalt Records,"2xLP, Album",,2013,4688671,Uncategorized,2024-01-02 10:00:00,Very Good Plus (VG+),Near Mint (NM or M-),signed'
    const result = await importCollectionCsv(csv)
    expect(result).toMatchObject({ kind: 'discogs', added: 1 })
    const [entry] = await getCollectionEntries()
    expect(entry?.item).toMatchObject({ mediaCondition: 'VG+', sleeveCondition: 'NM', notes: 'signed' })
    expect(entry?.release?.format).toBe('vinyl')
  })
})

describe('JSON backup', () => {
  const release = releaseFromSummary({
    discogsId: 9372284,
    artist: 'KęKę',
    title: 'Takie Rzeczy',
    format: 'vinyl',
    barcodes: ['5901874440525'],
  })

  it('exports and restores everything (replace)', async () => {
    await addToCollection(release, { mediaCondition: 'NM', notes: 'x' }, 'search')
    await addToWishlist({ ...release, discogsId: 1, title: 'Wish' })
    await db.settings.put({ key: 'theme', value: 'dark' })
    await db.settings.put({ key: 'discogsToken', value: 'secret-token' })
    await db.settings.put({ key: 'anthropicKey', value: 'secret-key' })
    const backup = await createBackup()
    expect(backup.settings).toEqual({ theme: 'dark' }) // keys never leave the browser
    expect(JSON.stringify(backup)).not.toContain('secret-')

    const text = JSON.stringify(backup)
    await db.delete()
    await db.open()
    const result = await restoreBackup(parseBackup(text), 'replace')
    expect(result).toEqual({ collection: 1, wishlist: 1 })
    expect(await db.collection.count()).toBe(1)
    expect((await db.settings.get('theme'))?.value).toBe('dark')
  })

  it('merges without breaking the unique wishlist index', async () => {
    await addToWishlist(release)
    const backup = await createBackup()
    await restoreBackup(backup, 'merge')
    await restoreBackup({ ...backup, wishlist: [{ ...backup.wishlist[0]!, id: 'other-id' }] }, 'merge')
    expect(await db.wishlist.count()).toBe(1)
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow('not valid JSON')
    expect(() => parseBackup('{"app":"other"}')).toThrow('not a Krążek backup')
    expect(() => parseBackup('{"app":"krazek","schemaVersion":99}')).toThrow('Unsupported')
    expect(() =>
      parseBackup('{"app":"krazek","schemaVersion":1,"releases":[{"discogsId":"x"}],"collection":[],"wishlist":[]}'),
    ).toThrow('Invalid release')
  })
})
