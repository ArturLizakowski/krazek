import { useEffect, useRef, useState, type RefObject } from 'react'
import { getDetector } from './detector'
import { createStabilityTracker, validCodes } from './stability'

export type DecoderStatus = 'idle' | 'loading' | 'ready' | 'error'

const FRAME_INTERVAL_MS = 150
const MAX_FRAME_WIDTH = 960

/**
 * While `active`, grabs frames from the video, decodes retail barcodes and calls
 * `onDetected` once with a code that was read in two consecutive frames.
 */
export function useBarcodeScanner(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
  onDetected: (code: string) => void,
) {
  const [decoder, setDecoder] = useState<DecoderStatus>('idle')
  const onDetectedRef = useRef(onDetected)

  useEffect(() => {
    onDetectedRef.current = onDetected
  })

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let timer: number | undefined
    const tracker = createStabilityTracker(2)
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })

    const loop = async () => {
      setDecoder('loading')
      let detector
      try {
        detector = await getDetector()
      } catch (error) {
        console.error('Barcode detector failed to load', error)
        if (!cancelled) setDecoder('error')
        return
      }
      if (cancelled) return
      setDecoder('ready')

      const tick = async () => {
        if (cancelled) return
        const video = videoRef.current
        if (video && context && video.readyState >= 2 && video.videoWidth > 0) {
          const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth)
          canvas.width = Math.round(video.videoWidth * scale)
          canvas.height = Math.round(video.videoHeight * scale)
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          try {
            const results = await detector.detect(context.getImageData(0, 0, canvas.width, canvas.height))
            const accepted = tracker.push(validCodes(results))
            if (accepted && !cancelled) {
              cancelled = true
              onDetectedRef.current(accepted)
              return
            }
          } catch (error) {
            console.warn('Barcode detection failed for a frame', error)
          }
        }
        timer = window.setTimeout(() => void tick(), FRAME_INTERVAL_MS)
      }
      void tick()
    }

    void loop()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      setDecoder('idle')
    }
  }, [active, videoRef])

  return { decoder }
}
