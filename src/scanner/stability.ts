import { digitsOnly, isValidGtin } from '../../shared/barcode'
import type { DetectedBarcode } from './detector'

/** Keeps only retail barcodes with a correct check digit and returns their digits. */
export function validCodes(results: readonly DetectedBarcode[]): string[] {
  return results
    .map((r) => digitsOnly(r.rawValue))
    .filter((code) => [8, 12, 13].includes(code.length) && isValidGtin(code))
}

/**
 * Accepts a code only after it was read in `required` consecutive frames that
 * contained a code. Frames without any code do not reset the streak (blur happens).
 */
export function createStabilityTracker(required = 2) {
  let last: string | null = null
  let streak = 0
  return {
    push(codes: readonly string[]): string | null {
      if (codes.length === 0) return null
      const code = codes[0]!
      if (code === last) streak++
      else {
        last = code
        streak = 1
      }
      return streak >= required ? code : null
    },
    reset() {
      last = null
      streak = 0
    },
  }
}
