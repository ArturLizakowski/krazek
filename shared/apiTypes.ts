/**
 * API contract shared by the frontend (src/) and the Cloudflare Worker (api/).
 * Keep this file dependency-free: it is compiled by both projects.
 */

export type MediaFormat = 'vinyl' | 'cd' | 'cassette' | 'other'

export const MEDIA_FORMATS: readonly MediaFormat[] = ['vinyl', 'cd', 'cassette', 'other']

/** Formats the user can pick when photographing a cover. */
export type CoverFormat = Exclude<MediaFormat, 'other'>

export interface Money {
  /** Amount in major currency units (e.g. 23.5 = 23,50). */
  amount: number
  /** ISO 4217 currency code. */
  currency: string
}

export interface Track {
  position: string
  title: string
  duration?: string
  type: 'track' | 'heading' | 'index'
}

export interface Label {
  name: string
  catalogNumber?: string
}

/** A search hit / candidate: enough to render a list row and open the details. */
export interface ReleaseSummary {
  discogsId: number
  artist: string
  title: string
  year?: number
  country?: string
  label?: string
  catalogNumber?: string
  format: MediaFormat
  formatDetails?: string
  thumbUrl?: string
  coverUrl?: string
  barcodes: string[]
}

export interface SearchParams {
  /** Free text query. */
  q?: string
  artist?: string
  title?: string
  catno?: string
  barcode?: string
  format?: MediaFormat
  page?: number
}

export interface SearchResponse {
  results: ReleaseSummary[]
  page: number
  pages: number
  total: number
}

export interface MarketData {
  lowestPrice?: Money
  numForSale?: number
  currency: string
}

export interface ReleaseDetails {
  discogsId: number
  artist: string
  artistCredit: string
  title: string
  year?: number
  released?: string
  country?: string
  labels: Label[]
  format: MediaFormat
  formatDetails?: string
  genres: string[]
  styles: string[]
  tracklist: Track[]
  barcodes: string[]
  coverUrl?: string
  thumbUrl?: string
  discogsUrl: string
  market: MarketData | null
  fetchedAt: string
}

/** What Claude vision read from a cover photo. */
export interface Identification {
  artist: string | null
  title: string | null
  /** 0..1 */
  confidence: number
  visibleText: string
}

export interface IdentifyResponse {
  identification: Identification
  /** Up to 5 Discogs candidates, best first. */
  candidates: ReleaseSummary[]
}

export interface HealthResponse {
  status: 'ok'
  version: string
  /** Which upstream credentials the server has (never the values themselves). */
  services: {
    /** DISCOGS_TOKEN is set: search, release details and prices work. */
    discogs: boolean
    /** ANTHROPIC_API_KEY is set: cover recognition (/identify) works. */
    vision: boolean
  }
}

export type ApiErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'rate_limited'
  | 'not_recognized'
  | 'upstream_error'
  | 'upstream_timeout'
  | 'not_configured'
  | 'internal'

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    message: string
    /** Seconds until the client may retry (for rate_limited). */
    retryAfter?: number
  }
}

/** Currencies accepted by Discogs' `curr_abbr` parameter. */
export const DISCOGS_CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'CHF',
  'MXN',
  'BRL',
  'NZD',
  'SEK',
  'ZAR',
] as const

export type DiscogsCurrency = (typeof DISCOGS_CURRENCIES)[number]

/** Maximum accepted size of an uploaded cover image (bytes). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024

/** Maximum number of candidates returned by /identify. */
export const MAX_IDENTIFY_CANDIDATES = 5
