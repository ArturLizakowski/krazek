import type { Label, MediaFormat, ReleaseDetails, ReleaseSummary, Track } from '../../shared/apiTypes'
import { digitsOnly } from '../../shared/barcode'
import type { DiscogsArtist, DiscogsRelease, DiscogsSearchResult } from './discogs'

const CD_FORMATS = new Set(['CD', 'CDr', 'SACD', 'Hybrid', 'CDV', 'DVD-Audio', 'Blu-spec CD'])

/** Discogs format names → our coarse format. */
export function mapFormat(names: readonly string[] | undefined): MediaFormat {
  const list = names ?? []
  if (list.includes('Vinyl') || list.includes('Lathe Cut') || list.includes('Flexi-disc')) return 'vinyl'
  if (list.some((n) => CD_FORMATS.has(n))) return 'cd'
  if (list.includes('Cassette') || list.includes('Microcassette')) return 'cassette'
  return 'other'
}

/** "Solar (21)" → "Solar", "Peja*" → "Peja" (Discogs disambiguation / ANV markers). */
export function cleanArtistName(name: string): string {
  return name
    .replace(/\s*\(\d+\)$/, '')
    .replace(/\*$/, '')
    .trim()
}

/** Full credit with join phrases: "Mielzky, Dwa Sławy, Pers (3) & Returners". */
export function artistCredit(artists: readonly DiscogsArtist[] | undefined): string {
  if (!artists?.length) return ''
  let credit = ''
  artists.forEach((artist, i) => {
    credit += artist.name
    if (i < artists.length - 1) {
      const join = artist.join?.trim()
      credit += !join || join === ',' ? ', ' : ` ${join} `
    }
  })
  return credit.trim()
}

/** Display name: the first artist, cleaned (credited name if present). */
export function primaryArtist(artists: readonly DiscogsArtist[] | undefined): string {
  const first = artists?.[0]
  if (!first) return ''
  return cleanArtistName(first.anv?.trim() || first.name)
}

/** Discogs search titles look like "Artist - Title". */
export function splitSearchTitle(title: string): { artist: string; title: string } {
  const index = title.indexOf(' - ')
  if (index === -1) return { artist: '', title: title.trim() }
  return { artist: title.slice(0, index).trim(), title: title.slice(index + 3).trim() }
}

function toYear(value: string | number | undefined | null): number | undefined {
  const year = typeof value === 'string' ? Number.parseInt(value, 10) : value
  return year && Number.isFinite(year) && year > 1800 ? year : undefined
}

function uniqueBarcodes(values: readonly string[]): string[] {
  return [...new Set(values.map(digitsOnly).filter((d) => d.length >= 8 && d.length <= 14))]
}

function cleanCatno(value: string | undefined): string | undefined {
  const v = value?.trim()
  return v && v.toLowerCase() !== 'none' ? v : undefined
}

export function summaryFromSearch(result: DiscogsSearchResult): ReleaseSummary {
  const { artist, title } = splitSearchTitle(result.title)
  return {
    discogsId: result.id,
    artist: artist
      .split(/,\s*|\s+&\s+/)
      .map(cleanArtistName)
      .join(', '),
    title,
    year: toYear(result.year),
    country: result.country || undefined,
    label: result.label?.[0],
    catalogNumber: cleanCatno(result.catno),
    format: mapFormat(result.format),
    formatDetails: result.format?.length ? result.format.join(', ') : undefined,
    thumbUrl: result.thumb || undefined,
    coverUrl: result.cover_image || undefined,
    barcodes: uniqueBarcodes(result.barcode ?? []),
  }
}

export function formatDetails(formats: DiscogsRelease['formats']): string | undefined {
  if (!formats?.length) return undefined
  return formats
    .map((f) => {
      const qty = f.qty && f.qty !== '1' ? `${f.qty}×` : ''
      return [`${qty}${f.name}`, ...(f.descriptions ?? []), ...(f.text ? [f.text] : [])].join(', ')
    })
    .join(' + ')
}

function mapTrack(track: NonNullable<DiscogsRelease['tracklist']>[number]): Track {
  const type = track.type_ === 'heading' || track.type_ === 'index' ? track.type_ : 'track'
  return {
    position: track.position?.trim() ?? '',
    title: track.title,
    ...(track.duration?.trim() ? { duration: track.duration.trim() } : {}),
    type,
  }
}

export function detailsFromRelease(release: DiscogsRelease, currency: string, now = new Date()): ReleaseDetails {
  const labels: Label[] = (release.labels ?? []).map((l) => ({
    name: cleanArtistName(l.name),
    ...(cleanCatno(l.catno) ? { catalogNumber: cleanCatno(l.catno) } : {}),
  }))
  const primary = release.images?.find((i) => i.type === 'primary') ?? release.images?.[0]
  const barcodes = uniqueBarcodes(
    (release.identifiers ?? []).filter((i) => i.type.toLowerCase() === 'barcode').map((i) => i.value),
  )
  const hasPrice = typeof release.lowest_price === 'number'
  return {
    discogsId: release.id,
    artist: primaryArtist(release.artists),
    artistCredit: artistCredit(release.artists),
    title: release.title,
    year: toYear(release.year),
    released: release.released || undefined,
    country: release.country || undefined,
    labels,
    format: mapFormat(release.formats?.map((f) => f.name)),
    formatDetails: formatDetails(release.formats),
    genres: release.genres ?? [],
    styles: release.styles ?? [],
    tracklist: (release.tracklist ?? []).map(mapTrack),
    barcodes,
    coverUrl: primary?.uri,
    thumbUrl: primary?.uri150 ?? primary?.uri,
    discogsUrl: release.uri || `https://www.discogs.com/release/${release.id}`,
    market: {
      currency,
      numForSale: release.num_for_sale ?? 0,
      ...(hasPrice ? { lowestPrice: { amount: Math.round(release.lowest_price! * 100) / 100, currency } } : {}),
    },
    fetchedAt: now.toISOString(),
  }
}
