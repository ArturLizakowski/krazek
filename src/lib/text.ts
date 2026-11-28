/** Lowercase and strip diacritics so "Kęką" matches "keka" and "Łódź" matches "lodz". */
export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .trim()
}

/** True when every whitespace-separated term of the query occurs in the haystack. */
export function matchesQuery(haystack: string, query: string): boolean {
  const terms = foldText(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const folded = foldText(haystack)
  return terms.every((term) => folded.includes(term))
}

/** Locale-aware comparison for sorting by artist/title. */
export function compareText(a: string, b: string, locale = 'pl'): number {
  return a.localeCompare(b, locale, { sensitivity: 'base', numeric: true })
}

/** Remove Discogs disambiguation numbers from artist credits: "Pers (3) & Kali (15)" → "Pers & Kali". */
export function displayCredit(credit: string): string {
  return credit.replace(/\s\(\d+\)(?=$|[\s,&/])/g, '').replace(/\*(?=$|[\s,&/])/g, '').trim()
}
