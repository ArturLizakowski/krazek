/** Raw Discogs API shapes (only the fields the app uses). */
export interface DiscogsSearchResult {
  id: number
  type: string
  title: string
  year?: string | number
  country?: string
  format?: string[]
  label?: string[]
  catno?: string
  barcode?: string[]
  genre?: string[]
  thumb?: string
  cover_image?: string
}

export interface DiscogsSearchResponse {
  pagination: { page: number; pages: number; per_page: number; items: number }
  results: DiscogsSearchResult[]
}

export interface DiscogsArtist {
  name: string
  anv?: string
  join?: string
}

export interface DiscogsRelease {
  id: number
  title: string
  artists?: DiscogsArtist[]
  labels?: { name: string; catno?: string }[]
  formats?: { name: string; qty?: string; descriptions?: string[]; text?: string }[]
  year?: number
  released?: string
  country?: string
  genres?: string[]
  styles?: string[]
  tracklist?: { position?: string; type_?: string; title: string; duration?: string }[]
  identifiers?: { type: string; value: string; description?: string }[]
  images?: { type: string; uri: string; uri150?: string }[]
  lowest_price?: number | null
  num_for_sale?: number
  uri?: string
}

export interface DiscogsSearchQuery {
  q?: string
  artist?: string
  release_title?: string
  catno?: string
  barcode?: string
  format?: string
  page?: number
  per_page?: number
}
