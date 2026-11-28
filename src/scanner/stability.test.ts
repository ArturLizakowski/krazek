import { describe, expect, it } from 'vitest'
import { classifyCameraError } from './useCamera'
import { createStabilityTracker, validCodes } from './stability'

describe('scanner helpers', () => {
  it('keeps only valid retail codes', () => {
    expect(
      validCodes([
        { rawValue: '5902898173314', format: 'ean_13' },
        { rawValue: '5902898173315', format: 'ean_13' }, // bad check digit
        { rawValue: '036000291452', format: 'upc_a' },
        { rawValue: '12345', format: 'ean_8' },
      ]),
    ).toEqual(['5902898173314', '036000291452'])
  })

  it('accepts a code after two consecutive reads', () => {
    const tracker = createStabilityTracker(2)
    expect(tracker.push(['111'])).toBeNull()
    expect(tracker.push([])).toBeNull() // blurry frame does not reset
    expect(tracker.push(['111'])).toBe('111')
  })

  it('resets the streak when a different code appears', () => {
    const tracker = createStabilityTracker(2)
    tracker.push(['111'])
    expect(tracker.push(['222'])).toBeNull()
    expect(tracker.push(['222'])).toBe('222')
    tracker.reset()
    expect(tracker.push(['222'])).toBeNull()
  })

  it('classifies getUserMedia errors', () => {
    expect(classifyCameraError(new DOMException('no', 'NotAllowedError'))).toBe('denied')
    expect(classifyCameraError(new DOMException('no', 'NotFoundError'))).toBe('unavailable')
    expect(classifyCameraError(new DOMException('busy', 'NotReadableError'))).toBe('error')
    expect(classifyCameraError('weird')).toBe('error')
  })
})
