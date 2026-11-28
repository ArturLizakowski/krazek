import type { MediaFormat, Track } from '../../shared/apiTypes'
import { digitsOnly } from '../../shared/barcode'
import { db } from '../db/db'
import { discogsReleaseUrl, upsertRelease } from '../db/repo'
import { GRADES, SLEEVE_GRADES, type CollectionEntry, type CollectionItem, type Grade, type ReleaseRecord, type SleeveGrade } from '../db/types'
import { csvToObjects, toCsv } from './csv'
import { splitGenres } from './genres'
import { nowIso, uuid } from './id'

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export const EXPORT_HEADERS = [
  'ItemId',
  'DiscogsReleaseId',
  'Artist',
  'Title',
  'Label',
  'CatalogNumber',
  'Format',
  'FormatDetails',
  'Year',
  'Country',
  'Genres',
  'Barcodes',
  'MediaCondition',
  'SleeveCondition',
  'PurchasePrice',
  'PurchaseCurrency',
  'PurchaseDate',
  'Shelf',
  'Position',
  'Color',
  'Notes',
  'AddedAt',
  'DiscogsUrl',
] as const

export function collectionToCsv(entries: readonly CollectionEntry[]): string {
  const rows = entries.map(({ item, release }) => [
    item.id,
    item.discogsId,
    release?.artist,
    release?.title,
    release?.labels[0]?.name,
    release?.labels[0]?.catalogNumber,
    release?.format,
    release?.formatDetails,
    release?.year,
    release?.country,
    release?.genres.join('; '),
    release?.barcodes.join('; '),
    item.mediaCondition,
    item.sleeveCondition,
    item.purchasePrice?.amount.toFixed(2),
    item.purchasePrice?.currency,
    item.purchaseDate,
    item.shelf,
    item.shelfPosition,
    item.color,
    item.notes,
    item.addedAt,
    release?.discogsUrl ?? discogsReleaseUrl(item.discogsId),
  ])
  return toCsv(EXPORT_HEADERS, rows)
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export type CsvKind = 'krazek' | 'collection-export' | 'discogs'

export class CsvFormatError extends Error {}

export function detectCsvKind(headers: readonly string[]): CsvKind | null {
  const has = (h: string) => headers.includes(h)
  if (has('ItemId') && has('DiscogsReleaseId')) return 'krazek'
  if (has('DiscogsReleaseId') && has('AlbumTitle')) return 'collection-export'
  if (has('release_id') && has('Catalog#')) return 'discogs'
  return null
}

interface ParsedRow {
  release: ReleaseRecord
  item: CollectionItem
  /** Stable id used to skip rows imported before. */
  dedupeKey: { kind: 'id'; value: string } | { kind: 'importId'; value: string }
}

function formatFrom(value: string): MediaFormat {
  const v = value.toLowerCase()
  if (/vinyl|winyl|(?:^|[\s,x\d])(?:lp|ep)\b|7"|10"|12"/.test(v)) return 'vinyl'
  if (/(?:^|[\s,x\d])cd|sacd/.test(v)) return 'cd'
  if (/cass|kaseta|\bmc\b/.test(v)) return 'cassette'
  return 'other'
}

function cleanCatno(value: string | undefined): string | undefined {
  const v = value?.trim()
  return v && v.toLowerCase() !== 'none' ? v : undefined
}

function toYear(value: string | undefined): number | undefined {
  const year = Number.parseInt(value ?? '', 10)
  return Number.isFinite(year) && year > 1800 ? year : undefined
}

function capitalize(value: string | undefined): string | undefined {
  const v = value?.trim()
  return v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : undefined
}

function toAmount(value: string | undefined): number | undefined {
  const n = Number((value ?? '').replace(',', '.').trim())
  return value?.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined
}

/** "2026-01-10 12:00:01" (local time) → ISO. */
function toIso(value: string | undefined): string {
  const v = value?.trim()
  if (!v) return nowIso()
  const date = new Date(v.includes('T') ? v : v.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? nowIso() : date.toISOString()
}

/** Parse "A1. Title" / "1. Title (3:14)" lines; other lines are side headings ("LP 1"). */
export function parseTracklist(text: string | undefined): Track[] {
  if (!text?.trim()) return []
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): Track => {
      const match = line.match(/^([A-Z]?\d+[a-z]?|[A-Z])\.\s+(.*)$/)
      if (!match) return { position: '', title: line, type: 'heading' }
      let title = match[2]!.trim()
      let duration: string | undefined
      const d = title.match(/\s*\((\d{1,2}:\d{2})\)\s*$/)
      if (d) {
        duration = d[1]
        title = title.slice(0, d.index).trim()
      }
      return { position: match[1]!, title, type: 'track', ...(duration ? { duration } : {}) }
    })
}

function barcodesFromIdentifiers(text: string | undefined): string[] {
  return [
    ...new Set(
      (text ?? '')
        .split(/\r?\n/)
        .filter((line) => /^barcode/i.test(line.trim()))
        .map((line) => digitsOnly(line.split(':').slice(1).join(':')))
        .filter((code) => code.length >= 8 && code.length <= 14),
    ),
  ]
}

const DISCOGS_GRADE: Record<string, Grade | SleeveGrade> = {
  'mint (m)': 'M',
  'near mint (nm or m-)': 'NM',
  'very good plus (vg+)': 'VG+',
  'very good (vg)': 'VG',
  'good plus (g+)': 'G+',
  'good (g)': 'G',
  'fair (f)': 'F',
  'poor (p)': 'P',
  generic: 'generic',
  'no cover': 'no-cover',
}

function grade(value: string | undefined): Grade | undefined {
  const v = value?.trim()
  if (!v) return undefined
  if ((GRADES as readonly string[]).includes(v)) return v as Grade
  const mapped = DISCOGS_GRADE[v.toLowerCase()]
  return mapped && (GRADES as readonly string[]).includes(mapped) ? (mapped as Grade) : undefined
}

function sleeveGrade(value: string | undefined): SleeveGrade | undefined {
  const v = value?.trim()
  if (!v) return undefined
  if ((SLEEVE_GRADES as readonly string[]).includes(v)) return v as SleeveGrade
  return DISCOGS_GRADE[v.toLowerCase()] as SleeveGrade | undefined
}

function baseRelease(discogsId: number, fields: Partial<ReleaseRecord>): ReleaseRecord {
  return {
    discogsId,
    artist: '',
    artistCredit: '',
    title: '',
    labels: [],
    format: 'other',
    genres: [],
    styles: [],
    barcodes: [],
    tracklist: [],
    discogsUrl: discogsReleaseUrl(discogsId),
    ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
  }
}

function parseRow(kind: CsvKind, row: Record<string, string>, index: number): ParsedRow {
  const idRaw = kind === 'discogs' ? row.release_id : row.DiscogsReleaseId
  const discogsId = Number.parseInt((idRaw ?? '').trim(), 10)
  if (!Number.isInteger(discogsId) || discogsId <= 0) throw new Error('missing DiscogsReleaseId')
  const now = nowIso()

  if (kind === 'collection-export') {
    const title = row.AlbumTitle?.trim()
    if (!title) throw new Error('missing AlbumTitle')
    const amount = toAmount(row.Price)
    const position = Number.parseInt(row.PositionInShelf ?? '', 10)
    const label = row.Label?.trim()
    return {
      release: baseRelease(discogsId, {
        artist: row.Artist?.trim() ?? '',
        artistCredit: row.ArtistSort?.trim() || row.Artist?.trim() || '',
        title,
        year: toYear(row.Released),
        country: row.Country?.trim() || undefined,
        labels: label ? [{ name: label, ...(cleanCatno(row.CatNo) ? { catalogNumber: cleanCatno(row.CatNo) } : {}) }] : [],
        format: formatFrom(row.Format ?? ''),
        formatDetails: row.Format?.trim() || undefined,
        genres: splitGenres(row.Genres ?? ''),
        barcodes: barcodesFromIdentifiers(row.Identifiers),
        tracklist: parseTracklist(row.Tracklist),
      }),
      item: {
        id: uuid(),
        discogsId,
        notes: row.Notes?.trim() ?? '',
        ...(amount !== undefined ? { purchasePrice: { amount, currency: row.Currency?.trim() || 'PLN' } } : {}),
        ...(row.Shelf?.trim() ? { shelf: row.Shelf.trim() } : {}),
        ...(Number.isInteger(position) && position > 0 ? { shelfPosition: position } : {}),
        ...(capitalize(row.Color) ? { color: capitalize(row.Color) } : {}),
        ...(row.Tags?.trim() ? {} : {}),
        source: 'import',
        importId: `ce:${row.UniqueId?.trim() || `${discogsId}:${index}`}`,
        addedAt: toIso(row.AddedAt),
        updatedAt: now,
      },
      dedupeKey: { kind: 'importId', value: `ce:${row.UniqueId?.trim() || `${discogsId}:${index}`}` },
    }
  }

  if (kind === 'krazek') {
    const amount = toAmount(row.PurchasePrice)
    const position = Number.parseInt(row.Position ?? '', 10)
    const label = row.Label?.trim()
    const itemId = row.ItemId?.trim() || uuid()
    return {
      release: baseRelease(discogsId, {
        artist: row.Artist?.trim() ?? '',
        artistCredit: row.Artist?.trim() ?? '',
        title: row.Title?.trim() ?? '',
        year: toYear(row.Year),
        country: row.Country?.trim() || undefined,
        labels: label ? [{ name: label, ...(cleanCatno(row.CatalogNumber) ? { catalogNumber: cleanCatno(row.CatalogNumber) } : {}) }] : [],
        format: (['vinyl', 'cd', 'cassette', 'other'] as const).find((f) => f === row.Format?.trim()) ?? formatFrom(row.Format ?? ''),
        formatDetails: row.FormatDetails?.trim() || undefined,
        genres: (row.Genres ?? '').split(';').map((g) => g.trim()).filter(Boolean),
        barcodes: (row.Barcodes ?? '').split(';').map(digitsOnly).filter((b) => b.length >= 8),
        discogsUrl: row.DiscogsUrl?.trim() || discogsReleaseUrl(discogsId),
      }),
      item: {
        id: itemId,
        discogsId,
        notes: row.Notes ?? '',
        ...(grade(row.MediaCondition) ? { mediaCondition: grade(row.MediaCondition) } : {}),
        ...(sleeveGrade(row.SleeveCondition) ? { sleeveCondition: sleeveGrade(row.SleeveCondition) } : {}),
        ...(amount !== undefined ? { purchasePrice: { amount, currency: row.PurchaseCurrency?.trim() || 'PLN' } } : {}),
        ...(row.PurchaseDate?.trim() ? { purchaseDate: row.PurchaseDate.trim() } : {}),
        ...(row.Shelf?.trim() ? { shelf: row.Shelf.trim() } : {}),
        ...(Number.isInteger(position) && position > 0 ? { shelfPosition: position } : {}),
        ...(row.Color?.trim() ? { color: row.Color.trim() } : {}),
        source: 'import',
        addedAt: toIso(row.AddedAt),
        updatedAt: now,
      },
      dedupeKey: { kind: 'id', value: itemId },
    }
  }

  // Discogs collection export.
  const importId = `dg:${discogsId}:${row['Date Added']?.trim() || index}`
  const label = row.Label?.split(',')[0]?.trim()
  return {
    release: baseRelease(discogsId, {
      artist: row.Artist?.replace(/\s*\(\d+\)$/, '').trim() ?? '',
      artistCredit: row.Artist?.trim() ?? '',
      title: row.Title?.trim() ?? '',
      year: toYear(row.Released),
      labels: label ? [{ name: label, ...(cleanCatno(row['Catalog#']) ? { catalogNumber: cleanCatno(row['Catalog#']) } : {}) }] : [],
      format: formatFrom(row.Format ?? ''),
      formatDetails: row.Format?.trim() || undefined,
    }),
    item: {
      id: uuid(),
      discogsId,
      notes: row['Collection Notes']?.trim() ?? '',
      ...(grade(row['Collection Media Condition']) ? { mediaCondition: grade(row['Collection Media Condition']) } : {}),
      ...(sleeveGrade(row['Collection Sleeve Condition'])
        ? { sleeveCondition: sleeveGrade(row['Collection Sleeve Condition']) }
        : {}),
      source: 'import',
      importId,
      addedAt: toIso(row['Date Added']),
      updatedAt: now,
    },
    dedupeKey: { kind: 'importId', value: importId },
  }
}

export interface CsvImportResult {
  kind: CsvKind
  added: number
  skipped: number
  errors: { row: number; message: string }[]
}

/** Import a collection CSV. Re-importing the same file adds nothing new. */
export async function importCollectionCsv(text: string): Promise<CsvImportResult> {
  const { headers, rows } = csvToObjects(text)
  const kind = detectCsvKind(headers)
  if (!kind) throw new CsvFormatError('Unsupported CSV columns')

  const parsed: ParsedRow[] = []
  const errors: CsvImportResult['errors'] = []
  rows.forEach((row, index) => {
    try {
      parsed.push(parseRow(kind, row, index))
    } catch (error) {
      errors.push({ row: index + 2, message: error instanceof Error ? error.message : String(error) })
    }
  })

  let added = 0
  let skipped = 0
  await db.transaction('rw', db.releases, db.collection, async () => {
    const existingIds = new Set(await db.collection.toCollection().primaryKeys())
    const existingImportIds = new Set(
      (await db.collection.where('importId').above('').toArray()).map((i) => i.importId),
    )
    for (const { release, item, dedupeKey } of parsed) {
      const exists =
        dedupeKey.kind === 'id' ? existingIds.has(dedupeKey.value) : existingImportIds.has(dedupeKey.value)
      if (exists) {
        skipped++
        continue
      }
      await upsertRelease(release)
      await db.collection.add(item)
      existingIds.add(item.id)
      if (item.importId) existingImportIds.add(item.importId)
      added++
    }
  })
  return { kind, added, skipped, errors }
}
