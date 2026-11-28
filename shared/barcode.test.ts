import { describe, expect, it } from 'vitest'
import {
  barcodeVariants,
  digitsOnly,
  gs1CheckDigit,
  isValidGtin,
  normalizeBarcode,
  sameBarcode,
  spacedBarcode,
} from './barcode'

describe('barcode helpers', () => {
  it('strips non-digits', () => {
    expect(digitsOnly('2 010000 033517')).toBe('2010000033517')
  })

  it('computes GS1 check digits', () => {
    expect(gs1CheckDigit('590123412345')).toBe(7) // 5901234123457
    expect(gs1CheckDigit('03600029145')).toBe(2) // UPC-A 036000291452
    expect(gs1CheckDigit('9638507')).toBe(4) // EAN-8 96385074
  })

  it('validates GTINs', () => {
    expect(isValidGtin('5901234123457')).toBe(true)
    expect(isValidGtin('5901234123458')).toBe(false)
    expect(isValidGtin('036000291452')).toBe(true)
    expect(isValidGtin('96385074')).toBe(true)
    expect(isValidGtin('12345')).toBe(false)
    expect(isValidGtin('abc')).toBe(false)
  })

  it('normalises EAN-13 with leading zero to UPC-A', () => {
    expect(normalizeBarcode('0036000291452')).toBe('036000291452')
    expect(normalizeBarcode('5901234123457')).toBe('5901234123457')
  })

  it('produces lookup variants', () => {
    expect(barcodeVariants('036000291452').sort()).toEqual(['0036000291452', '036000291452'])
    expect(barcodeVariants('0036000291452').sort()).toEqual(['0036000291452', '036000291452'])
    expect(barcodeVariants('5901234123457')).toEqual(['5901234123457'])
  })

  it('compares spellings', () => {
    expect(sameBarcode('0 36000 29145 2', '0036000291452')).toBe(true)
    expect(sameBarcode('5901234123457', '5901234123450')).toBe(false)
  })

  it('formats codes with the printed spaces', () => {
    expect(spacedBarcode('5902898173314')).toBe('5 902898 173314')
    expect(spacedBarcode('093624905592')).toBe('0 93624 90559 2')
    expect(spacedBarcode('96385074')).toBeNull()
  })
})
