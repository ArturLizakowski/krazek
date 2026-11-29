/**
 * Barcode helpers (scanner, local matching and Discogs lookups).
 * Supports EAN-13, UPC-A (12), EAN-8 and UPC-E (8, only digit normalisation).
 */

/** Strip everything that is not a digit ("2 010000 033517" -> "2010000033517"). */
export function digitsOnly(raw: string): string {
  return raw.replace(/\D+/g, '')
}

/** GS1 mod-10 check digit for the given payload (all digits except the check digit). */
export function gs1CheckDigit(payload: string): number {
  let sum = 0
  // Weights alternate 3,1,3,1... starting from the rightmost payload digit.
  for (let i = payload.length - 1, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += Number(payload[i]) * weight
  }
  return (10 - (sum % 10)) % 10
}

/** True for a GTIN-8/12/13/14 with a correct check digit. */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code)) return false
  if (![8, 12, 13, 14].includes(code.length)) return false
  const payload = code.slice(0, -1)
  return gs1CheckDigit(payload) === Number(code.at(-1))
}

/**
 * Normalise a scanned/typed barcode to the canonical form used for lookups:
 * - digits only
 * - EAN-13 with a leading 0 is a UPC-A in disguise -> returned as 12 digits
 */
export function normalizeBarcode(raw: string): string {
  const digits = digitsOnly(raw)
  if (digits.length === 13 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

/**
 * Alternative spellings of the same code to try when a search returns nothing
 * (Discogs stores barcodes inconsistently: with/without the leading 0).
 */
export function barcodeVariants(raw: string): string[] {
  const digits = digitsOnly(raw)
  const variants = new Set<string>([digits])
  if (digits.length === 13 && digits.startsWith('0')) variants.add(digits.slice(1))
  if (digits.length === 12) variants.add(`0${digits}`)
  return [...variants]
}

/**
 * The code as printed under the bars, with the usual spaces
 * (EAN-13 "5 902898 173314", UPC-A "0 93624 90559 2"). Discogs users often
 * enter barcodes this way. Returns null for other lengths.
 */
export function spacedBarcode(raw: string): string | null {
  const d = digitsOnly(raw)
  if (d.length === 13) return `${d[0]} ${d.slice(1, 7)} ${d.slice(7)}`
  if (d.length === 12) return `${d[0]} ${d.slice(1, 6)} ${d.slice(6, 11)} ${d[11]}`
  return null
}

/** Do two barcode spellings denote the same product? */
export function sameBarcode(a: string, b: string): boolean {
  return normalizeBarcode(a) === normalizeBarcode(b)
}
