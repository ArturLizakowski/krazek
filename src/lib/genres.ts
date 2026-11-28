/** Discogs top-level genres. Some contain commas, so "a, b" lists cannot be split naively. */
export const DISCOGS_GENRES = [
  'Blues',
  'Brass & Military',
  "Children's",
  'Classical',
  'Electronic',
  'Folk, World, & Country',
  'Funk / Soul',
  'Hip Hop',
  'Jazz',
  'Latin',
  'Non-Music',
  'Pop',
  'Reggae',
  'Rock',
  'Stage & Screen',
] as const

/** "Electronic, Folk, World, & Country, Stage & Screen" → ["Electronic", "Folk, World, & Country", "Stage & Screen"]. */
export function splitGenres(value: string): string[] {
  let rest = value
  const found: { genre: string; index: number }[] = []
  for (const genre of [...DISCOGS_GENRES].sort((a, b) => b.length - a.length)) {
    const index = rest.indexOf(genre)
    if (index !== -1) {
      found.push({ genre, index: value.indexOf(genre) })
      rest = rest.replace(genre, '|'.repeat(genre.length))
    }
  }
  // Unknown leftovers (e.g. styles) are kept as plain comma/semicolon separated items.
  const leftovers = rest
    .split(/[;,]/)
    .map((s) => s.replace(/\|/g, '').trim())
    .filter(Boolean)
  return [...found.sort((a, b) => a.index - b.index).map((f) => f.genre), ...leftovers]
}
