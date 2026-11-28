import type { MediaFormat, Money } from '../../shared/apiTypes'
import type { CollectionEntry, Grade } from '../db/types'
import { sumByCurrency } from './format'
import { compareText, matchesQuery } from './text'

export const SORTS = ['added', 'artist', 'title', 'yearDesc', 'yearAsc', 'priceDesc', 'valueDesc', 'shelf'] as const
export type SortKey = (typeof SORTS)[number]

export interface CollectionFilters {
  format?: MediaFormat
  /** A Goldmine grade or "none" (not graded). */
  condition?: Grade | 'none'
  genre?: string
  /** A shelf name or "none". */
  shelf?: string
}

export function activeFilterCount(filters: CollectionFilters): number {
  return Object.values(filters).filter(Boolean).length
}

function searchText({ item, release }: CollectionEntry): string {
  return [
    release?.artist,
    release?.artistCredit,
    release?.title,
    ...(release?.labels ?? []).flatMap((l) => [l.name, l.catalogNumber]),
    ...(release?.barcodes ?? []),
    release?.year,
    item.notes,
    item.color,
  ]
    .filter(Boolean)
    .join(' ')
}

export function filterEntries(entries: readonly CollectionEntry[], query: string, filters: CollectionFilters) {
  return entries.filter((entry) => {
    const { item, release } = entry
    if (filters.format && release?.format !== filters.format) return false
    if (filters.condition) {
      if (filters.condition === 'none' ? item.mediaCondition : item.mediaCondition !== filters.condition) return false
    }
    if (filters.genre && !release?.genres.includes(filters.genre)) return false
    if (filters.shelf) {
      if (filters.shelf === 'none' ? item.shelf : item.shelf !== filters.shelf) return false
    }
    return query.trim() ? matchesQuery(searchText(entry), query) : true
  })
}

/** Market value of one copy: the cached lowest Discogs price. */
export function marketValue(entry: CollectionEntry): Money | undefined {
  return entry.release?.market?.lowestPrice
}

const byArtist = (a: CollectionEntry, b: CollectionEntry, locale: string) =>
  compareText(a.release?.artist ?? '', b.release?.artist ?? '', locale) ||
  (a.release?.year ?? 0) - (b.release?.year ?? 0) ||
  compareText(a.release?.title ?? '', b.release?.title ?? '', locale)

export function sortEntries(entries: readonly CollectionEntry[], sort: SortKey, locale = 'pl'): CollectionEntry[] {
  const list = [...entries]
  const missingLast = (v: number | undefined) => (v === undefined ? Number.NEGATIVE_INFINITY : v)
  switch (sort) {
    case 'artist':
      return list.sort((a, b) => byArtist(a, b, locale))
    case 'title':
      return list.sort((a, b) => compareText(a.release?.title ?? '', b.release?.title ?? '', locale) || byArtist(a, b, locale))
    case 'yearDesc':
      return list.sort((a, b) => missingLast(b.release?.year) - missingLast(a.release?.year) || byArtist(a, b, locale))
    case 'yearAsc':
      return list.sort(
        (a, b) => (a.release?.year ?? Number.POSITIVE_INFINITY) - (b.release?.year ?? Number.POSITIVE_INFINITY) || byArtist(a, b, locale),
      )
    case 'priceDesc':
      return list.sort((a, b) => missingLast(b.item.purchasePrice?.amount) - missingLast(a.item.purchasePrice?.amount))
    case 'valueDesc':
      return list.sort((a, b) => missingLast(marketValue(b)?.amount) - missingLast(marketValue(a)?.amount))
    case 'shelf':
      return list.sort(
        (a, b) =>
          compareText(a.item.shelf ?? '￿', b.item.shelf ?? '￿', locale) ||
          (a.item.shelfPosition ?? Number.MAX_SAFE_INTEGER) - (b.item.shelfPosition ?? Number.MAX_SAFE_INTEGER) ||
          byArtist(a, b, locale),
      )
    case 'added':
    default:
      return list.sort((a, b) => b.item.addedAt.localeCompare(a.item.addedAt))
  }
}

export interface CollectionSummary {
  items: number
  releases: number
  purchase: Money[]
  market: Money[]
  /** Copies with a known market price. */
  marketKnown: number
}

export function summarize(entries: readonly CollectionEntry[]): CollectionSummary {
  const values = entries.map(marketValue)
  return {
    items: entries.length,
    releases: new Set(entries.map((e) => e.item.discogsId)).size,
    purchase: sumByCurrency(entries.map((e) => e.item.purchasePrice)),
    market: sumByCurrency(values),
    marketKnown: values.filter(Boolean).length,
  }
}

/** Values present in the collection, for filter choices. */
export function facets(entries: readonly CollectionEntry[]) {
  const formats = new Set<MediaFormat>()
  const genres = new Set<string>()
  const shelves = new Set<string>()
  const conditions = new Set<Grade>()
  let ungraded = false
  let noShelf = false
  for (const { item, release } of entries) {
    if (release) {
      formats.add(release.format)
      release.genres.forEach((g) => genres.add(g))
    }
    if (item.shelf) shelves.add(item.shelf)
    else noShelf = true
    if (item.mediaCondition) conditions.add(item.mediaCondition)
    else ungraded = true
  }
  return {
    formats: [...formats],
    genres: [...genres].sort((a, b) => compareText(a, b)),
    shelves: [...shelves].sort((a, b) => compareText(a, b)),
    conditions: [...conditions],
    ungraded,
    noShelf,
  }
}
